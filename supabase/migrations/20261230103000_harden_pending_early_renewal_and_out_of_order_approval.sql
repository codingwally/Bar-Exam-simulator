-- Hardening audit fix (2026-12-30):
-- 1. Allow early renewal even when a user's prior payment proof is still
--    pending admin review once <= 7 days remain on the current immediate-access
--    window (capped at 2 concurrent unexpired pending proofs), and auto-stack
--    +30 days onto greatest(now, active_subscription_end, active_pending_end).
-- 2. Return the furthest active pending expiry in
--    phase4_access_snapshot_pre_september_cutover.
-- 3. Make out-of-order late admin approvals in phase4_admin_review_payment
--    100% safe: approving a newer stacked proof first never shortens its
--    promised stacked expiry, and approving an older already-covered proof
--    afterward never double-extends or shortens subscriptions.expires_at.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- ---------------------------------------------------------------------------
-- 1. Harden v3 & v4: 7-day early renewal on pending + stack on pending expiry
-- ---------------------------------------------------------------------------

do $harden_v3_v4$
declare
  v_proc regprocedure;
  v_def text;
  v_patched text;
  v_guard_pattern text := $p$if\s+exists\s*\(\s*select\s+1\s+from\s+public\.payment_requests\s+r\s+where\s+r\.user_id\s*=\s*p_user_id\s+and\s+r\.status\s+in\s*\(\s*'pending'\s*,\s*'needs_information'\s*\)\s+and\s*\(\s*\(\s*r\.provisional_access_expires_at\s+is\s+not\s+null\s+and\s+r\.provisional_access_expires_at\s*>\s*v_now\s+and\s+r\.provisional_access_revoked_at\s+is\s+null\s*\)\s+or\s*\(\s*r\.provisional_access_expires_at\s+is\s+null\s+and\s+r\.submitted_at\s*>\s*v_now\s*-\s*interval\s+'24 hours'\s*\)\s*\)\s*\)\s+then\s+raise\s+exception\s+'A payment request is already awaiting review';\s+end\s+if;$p$;
  v_guard_replacement text := $r$/* pending-early-renewal-7d-v1 */
  if exists (
    select 1
    from public.payment_requests r
    where r.user_id = p_user_id
      and r.status in ('pending', 'needs_information')
      and (
        (
          r.provisional_access_expires_at is not null
          and r.provisional_access_expires_at > v_now + interval '7 days'
          and r.provisional_access_revoked_at is null
        )
        or (
          r.provisional_access_expires_at is null
          and r.submitted_at > v_now - interval '24 hours'
        )
      )
  ) or (
    select count(*)
    from public.payment_requests r
    where r.user_id = p_user_id
      and r.status in ('pending', 'needs_information')
      and r.provisional_access_expires_at is not null
      and r.provisional_access_expires_at > v_now
      and r.provisional_access_revoked_at is null
  ) >= 2 then
    raise exception 'A payment request is already awaiting review';
  end if;$r$;
  v_stack_pattern text := $p$/\*\s*early-renewal-auto-stack-v1\s*\*/\s*least\(\s*v_now\s*\+\s*interval\s+'732 days',\s*public\.phase4_exact_payment_term_end\(\s*greatest\(\s*v_now,\s*coalesce\(\(\s*select\s+max\(s\.expires_at\)\s+from\s+public\.subscriptions\s+s\s+where\s+s\.user_id\s*=\s*p_user_id\s+and\s+s\.status\s*=\s*'active'\s+and\s+s\.starts_at\s*<=\s*v_now\s+and\s+s\.expires_at\s+is\s+not\s+null\s+and\s+s\.expires_at\s*>\s*v_now\s*\),\s*v_now\)\s*\),\s*coalesce\(v_plan\.duration_days,\s*30\)\s*\)\s*\)$p$;
  v_stack_replacement text := $r$/* early-renewal-auto-stack-v2 */ least(
      v_now + interval '732 days',
      public.phase4_exact_payment_term_end(
        greatest(
          v_now,
          coalesce((
            select max(s.expires_at)
            from public.subscriptions s
            where s.user_id = p_user_id
              and s.status = 'active'
              and s.starts_at <= v_now
              and s.expires_at is not null
              and s.expires_at > v_now
          ), v_now),
          coalesce((
            select max(p.provisional_access_expires_at)
            from public.payment_requests p
            where p.user_id = p_user_id
              and p.status in ('pending', 'needs_information')
              and p.provisional_access_started_at is not null
              and p.provisional_access_revoked_at is null
              and p.provisional_access_expires_at > v_now
          ), v_now)
        ),
        coalesce(v_plan.duration_days, 30)
      )
    )$r$;
begin
  foreach v_proc in array array[
    'public.phase4_create_payment_request_v3(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure,
    'public.phase4_create_payment_request_v4(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure
  ] loop
    v_def := replace(pg_catalog.pg_get_functiondef(v_proc), chr(13), '');
    v_patched := v_def;
    if position('pending-early-renewal-7d-v1' in v_patched) = 0 then
      v_patched := pg_catalog.regexp_replace(v_patched, v_guard_pattern, v_guard_replacement);
      if v_patched = v_def then
        raise exception 'Pending guard anchor not matched in %', v_proc::text;
      end if;
    end if;
    if position('early-renewal-auto-stack-v2' in v_patched) = 0 then
      v_def := v_patched;
      v_patched := pg_catalog.regexp_replace(v_patched, v_stack_pattern, v_stack_replacement);
      if v_patched = v_def then
        raise exception 'Early renewal stack v1 anchor not matched in %', v_proc::text;
      end if;
    end if;
    execute v_patched;
  end loop;
end;
$harden_v3_v4$;

-- ---------------------------------------------------------------------------
-- 2. Return furthest active pending expiry in pre_september_cutover snapshot
-- ---------------------------------------------------------------------------

do $harden_pre_september_snapshot$
declare
  v_proc regprocedure := 'public.phase4_access_snapshot_pre_september_cutover(uuid,boolean,text)'::regprocedure;
  v_def text := replace(pg_catalog.pg_get_functiondef(v_proc), chr(13), '');
  v_patched text;
begin
  if position('pending-furthest-expiry-v1' in v_def) > 0 then
    return;
  end if;
  v_patched := pg_catalog.regexp_replace(
    v_def,
    'and\s+r\.provisional_access_revoked_at\s+is\s+null\s+order\s+by\s+r\.submitted_at\s+desc\s+limit\s+1;',
    'and r.provisional_access_revoked_at is null /* pending-furthest-expiry-v1 */ order by r.provisional_access_expires_at desc, r.submitted_at desc limit 1;'
  );
  if v_patched = v_def then
    raise exception 'Pending ordering anchor not matched in phase4_access_snapshot_pre_september_cutover';
  end if;
  execute v_patched;
end;
$harden_pre_september_snapshot$;

-- ---------------------------------------------------------------------------
-- 3. Out-of-order late approval safety in phase4_admin_review_payment
-- ---------------------------------------------------------------------------

do $harden_admin_review_out_of_order$
declare
  v_proc regprocedure := 'public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure;
  v_def text := replace(pg_catalog.pg_get_functiondef(v_proc), chr(13), '');
  v_patched text := v_def;
  v_branch1_pattern text := $p$elsif\s+v_mode\s*=\s*'rolling_days'\s+and\s+v_subscription\.id\s+is\s+not\s+null\s+and\s+v_subscription\.expires_at\s+is\s+not\s+null\s+then\s+v_previous_subscription\s*:=\s*to_jsonb\(v_subscription\);\s+v_prior_expiry\s*:=\s*v_subscription\.expires_at;\s+v_base\s*:=\s*greatest\(v_term_start,\s*v_subscription\.expires_at\);\s+v_expires_at\s*:=\s*public\.phase4_exact_payment_term_end\(v_base,\s*v_duration\);\s+v_purchased_start\s*:=\s*v_base;\s+v_purchased_end\s*:=\s*v_expires_at;$p$;
  v_branch1_replacement text := $r$elsif v_mode = 'rolling_days'
       and v_subscription.id is not null
       and v_subscription.expires_at is not null
       and v_activation_anchor
       and v_payment.provisional_access_started_at is not null
       and v_payment.provisional_access_revoked_at is null
       and v_payment.provisional_access_expires_at is not null
       and v_payment.provisional_access_expires_at <= v_subscription.expires_at then
      /* out-of-order-approval-safe-v1 */
      v_history_action := null;
      v_entitlement_changed := false;
      v_prior_expiry := v_subscription.expires_at;
      v_purchased_end := v_payment.provisional_access_expires_at;
      v_purchased_start := v_purchased_end - pg_catalog.make_interval(hours => 24 * v_duration);

    elsif v_mode = 'rolling_days'
       and v_subscription.id is not null
       and v_subscription.expires_at is not null then
      v_previous_subscription := to_jsonb(v_subscription);
      v_prior_expiry := v_subscription.expires_at;
      v_base := greatest(v_term_start, v_subscription.expires_at);
      v_expires_at := public.phase4_exact_payment_term_end(v_base, v_duration);
      if v_activation_anchor
         and v_payment.provisional_access_started_at is not null
         and v_payment.provisional_access_revoked_at is null
         and v_payment.provisional_access_expires_at is not null
         and v_payment.provisional_access_expires_at > v_expires_at then
        v_expires_at := v_payment.provisional_access_expires_at;
        v_purchased_end := v_expires_at;
        v_purchased_start := v_expires_at - pg_catalog.make_interval(hours => 24 * v_duration);
      else
        v_purchased_start := v_base;
        v_purchased_end := v_expires_at;
      end if;$r$;
  v_branch2_pattern text := $p$if\s+v_mode\s*=\s*'rolling_days'\s+then\s+v_base\s*:=\s*v_term_start;\s+v_expires_at\s*:=\s*public\.phase4_exact_payment_term_end\(v_base,\s*v_duration\);\s+v_purchased_start\s*:=\s*v_base;\s+v_purchased_end\s*:=\s*v_expires_at;$p$;
  v_branch2_replacement text := $r$if v_mode = 'rolling_days' then
        /* out-of-order-approval-nullsub-v1 */
        v_base := v_term_start;
        v_expires_at := public.phase4_exact_payment_term_end(v_base, v_duration);
        if v_activation_anchor
           and v_payment.provisional_access_started_at is not null
           and v_payment.provisional_access_revoked_at is null
           and v_payment.provisional_access_expires_at is not null
           and v_payment.provisional_access_expires_at > v_expires_at then
          v_expires_at := v_payment.provisional_access_expires_at;
          v_purchased_end := v_expires_at;
          v_purchased_start := v_expires_at - pg_catalog.make_interval(hours => 24 * v_duration);
        else
          v_purchased_start := v_base;
          v_purchased_end := v_expires_at;
        end if;$r$;
begin
  if position('out-of-order-approval-safe-v1' in v_patched) = 0 then
    v_patched := pg_catalog.regexp_replace(v_patched, v_branch1_pattern, v_branch1_replacement);
    if v_patched = v_def then
      raise exception 'Branch 1 anchor not matched in phase4_admin_review_payment';
    end if;
  end if;
  if position('out-of-order-approval-nullsub-v1' in v_patched) = 0 then
    v_def := v_patched;
    v_patched := pg_catalog.regexp_replace(v_patched, v_branch2_pattern, v_branch2_replacement);
    if v_patched = v_def then
      raise exception 'Branch 2 anchor not matched in phase4_admin_review_payment';
    end if;
  end if;
  execute v_patched;
end;
$harden_admin_review_out_of_order$;

-- ---------------------------------------------------------------------------
-- 4. Self-verification before commit
-- ---------------------------------------------------------------------------

do $verify_hardening$
declare
  v_v3 text := pg_catalog.pg_get_functiondef('public.phase4_create_payment_request_v3(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure);
  v_v4 text := pg_catalog.pg_get_functiondef('public.phase4_create_payment_request_v4(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure);
  v_snap text := pg_catalog.pg_get_functiondef('public.phase4_access_snapshot_pre_september_cutover(uuid,boolean,text)'::regprocedure);
  v_adm text := pg_catalog.pg_get_functiondef('public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure);
begin
  if position('pending-early-renewal-7d-v1' in v_v3) = 0 or position('early-renewal-auto-stack-v2' in v_v3) = 0 then
    raise exception 'Verification failed: v3 markers missing';
  end if;
  if position('pending-early-renewal-7d-v1' in v_v4) = 0 or position('early-renewal-auto-stack-v2' in v_v4) = 0 then
    raise exception 'Verification failed: v4 markers missing';
  end if;
  if position('pending-furthest-expiry-v1' in v_snap) = 0 then
    raise exception 'Verification failed: snapshot ordering marker missing';
  end if;
  if position('out-of-order-approval-safe-v1' in v_adm) = 0 or position('out-of-order-approval-nullsub-v1' in v_adm) = 0 then
    raise exception 'Verification failed: out-of-order admin approval markers missing';
  end if;
end;
$verify_hardening$;

commit;
