-- Early-renewal auto-stacking for immediate 30-day access upon proof upload.
-- Owner policy (2026-12-30):
-- 1. Never block an active subscriber from uploading a renewal proof in advance.
-- 2. If the user already has an active finite subscription, the immediate
--    30-day window automatically stacks onto their current expiry date
--    (greatest(now, active_subscription_expires_at) + plan duration), so early
--    renewers never lose remaining days even without manual approval.
-- 3. Manual approval anchors cleanly to the upload start, matching the exact
--    stacked expiry whether approved before or after the prior term expires.
-- 4. Rejecting a fake early-renewal proof revokes only the extension and leaves
--    the original active subscription untouched.
-- 5. phase4_access_snapshot and astra_simulator_entitlement surface the stacked
--    expiry immediately so Profile and Pricing reflect the renewal right away.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- ---------------------------------------------------------------------------
-- 1. Allow stacked early-renewal provisional windows up to 732 days ahead
-- ---------------------------------------------------------------------------

alter table public.payment_requests
  drop constraint if exists payment_requests_provisional_window_check;

alter table public.payment_requests
  add constraint payment_requests_provisional_window_check check (
    (provisional_access_started_at is null and provisional_access_expires_at is null)
    or (
      provisional_access_started_at is not null
      and provisional_access_expires_at is not null
      and provisional_access_expires_at > provisional_access_started_at
      and provisional_access_expires_at <= provisional_access_started_at + interval '732 days'
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Auto-stack early renewal immediate windows in v3 and v4 (whitespace-safe)
-- ---------------------------------------------------------------------------

do $patch_v3_v4_early_renewal$
declare
  v_proc regprocedure;
  v_def text;
  v_patched text;
  v_pattern text := 'else\s+public\.phase4_exact_payment_term_end\(\s*v_now\s*,\s*coalesce\(v_plan\.duration_days,\s*30\)\s*\)';
  v_replacement text := $s$else /* early-renewal-auto-stack-v1 */ least(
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
          ), v_now)
        ),
        coalesce(v_plan.duration_days, 30)
      )
    )$s$;
begin
  foreach v_proc in array array[
    'public.phase4_create_payment_request_v3(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure,
    'public.phase4_create_payment_request_v4(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure
  ] loop
    v_def := replace(pg_catalog.pg_get_functiondef(v_proc), chr(13), '');
    if position('early-renewal-auto-stack-v1' in v_def) = 0 then
      v_patched := pg_catalog.regexp_replace(v_def, v_pattern, v_replacement);
      if v_patched = v_def then
        raise exception 'Provisional term anchor not matched in %', v_proc::text;
      end if;
      execute v_patched;
    end if;
  end loop;
end;
$patch_v3_v4_early_renewal$;

-- ---------------------------------------------------------------------------
-- 3. Admin approval: anchor cleanly for both normal and early-stacked renewals
-- ---------------------------------------------------------------------------

do $patch_admin_review_early_renewal$
declare
  v_def text;
  v_patched text;
begin
  v_def := replace(pg_catalog.pg_get_functiondef(
    'public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure
  ), chr(13), '');
  if position('immediate-30d-approval-anchor-v2' in v_def) > 0 then
    return;
  end if;
  v_patched := pg_catalog.regexp_replace(
    v_def,
    'and\s+v_payment\.provisional_access_expires_at\s*=\s*public\.phase4_exact_payment_term_end\(\s*v_payment\.provisional_access_started_at,\s*v_duration\s*\)',
    'and v_payment.provisional_access_expires_at is not null'
  );
  if v_patched = v_def then
    raise exception 'phase4_admin_review_payment v1 predicate not matched';
  end if;
  v_patched := replace(
    v_patched,
    'immediate-30d-approval-anchor-v1',
    'immediate-30d-approval-anchor-v2'
  );
  execute v_patched;
end;
$patch_admin_review_early_renewal$;

-- ---------------------------------------------------------------------------
-- 4. Surface stacked early-renewal expiry immediately in phase4_access_snapshot
--    and private.astra_simulator_entitlement
-- ---------------------------------------------------------------------------

create or replace function public.phase4_access_snapshot(
  p_user_id uuid,
  p_activate_trial boolean default false,
  p_request_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_access jsonb;
  v_basis text;
  v_label text;
  v_current_end timestamptz;
  v_pending_end timestamptz;
begin
  v_access := public.phase4_access_snapshot_pre_september_cutover(
    p_user_id, p_activate_trial, p_request_key
  );
  v_basis := lower(btrim(coalesce(v_access->>'basis', '')));
  v_label := case
    when v_basis in ('super_admin', 'founder_admin') then v_access->>'accountLabel'
    when v_basis in ('founding_beta', 'free_beta', 'global_beta_all_access')
      then 'Complimentary Access'
    when v_basis = 'provisional_payment' then 'Payment under review'
    when v_basis in ('early_access', 'paid_subscription') then 'Paid Access'
    when v_basis in (
      'trial_tokens_exhausted', 'insufficient_introductory_tokens',
      'payment_required', 'paid_subscription_expired', 'plan_selection_required',
      'trial_expired'
    ) then 'Regular Subscription required'
    else regexp_replace(
      coalesce(v_access->>'accountLabel', ''),
      '(Founding Beta|Early Access)',
      'Access',
      'gi'
    )
  end;
  v_access := v_access || jsonb_build_object('accountLabel', nullif(btrim(v_label), ''));

  if v_basis in ('paid_subscription', 'early_access')
     and nullif(btrim(coalesce(v_access->>'entitlementEndsAt', '')), '') is not null then
    v_current_end := (v_access->>'entitlementEndsAt')::timestamptz;
    select max(p.provisional_access_expires_at) into v_pending_end
    from public.payment_requests p
    where p.user_id = p_user_id
      and p.status in ('pending', 'needs_information')
      and p.provisional_access_started_at is not null
      and p.provisional_access_revoked_at is null
      and p.provisional_access_expires_at > v_now
      and nullif(btrim(p.proof_object_path), '') is not null;

    if v_pending_end is not null and v_pending_end > v_current_end then
      v_access := v_access || jsonb_build_object(
        'entitlementEndsAt', v_pending_end,
        'paymentState', 'pending'
      );
    end if;
  end if;

  return v_access;
end;
$$;

revoke all on function public.phase4_access_snapshot(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.phase4_access_snapshot(uuid, boolean, text)
  to service_role;

create or replace function private.astra_simulator_entitlement(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := statement_timestamp();
  v_basis text;
  v_ends timestamptz;
  v_pending_ends timestamptz;
begin
  if p_user_id is null or not exists (
    select 1 from auth.users where id = p_user_id and coalesce(is_anonymous, false) = false
  ) then
    return jsonb_build_object('allowed', false, 'unlimited', false, 'track', 'bar_feels');
  end if;
  if public.dd2026_is_admin(p_user_id) then
    v_basis := 'admin';
  else
    select case when s.plan_code = 'early_access_beta' then 'early_access' else 'paid_subscription' end,
           s.expires_at into v_basis, v_ends
    from public.subscriptions s
    where s.user_id = p_user_id
      and s.status = 'active'
      and s.source in ('manual_payment', 'admin_adjustment', 'migration', 'complimentary')
      and s.starts_at <= v_now
      and (s.expires_at is null or s.expires_at > v_now)
    order by s.expires_at desc nulls first, s.updated_at desc
    limit 1;

    select max(p.provisional_access_expires_at) into v_pending_ends
    from public.payment_requests p
    where p.user_id = p_user_id
      and p.status in ('pending', 'needs_information')
      and p.provisional_access_started_at is not null
      and p.provisional_access_expires_at > v_now
      and p.provisional_access_revoked_at is null
      and nullif(btrim(p.proof_object_path), '') is not null;

    if v_basis is not null and v_ends is not null and v_pending_ends is not null and v_pending_ends > v_ends then
      v_ends := v_pending_ends;
    end if;

    if v_basis is null then
      select 'founding_beta', b.expires_at into v_basis, v_ends
      from public.free_beta_access b
      where b.user_id = p_user_id
        and b.enabled
        and b.access_program = 'founding_beta_2026'
        and (b.expires_at is null or b.expires_at > v_now)
      limit 1;
    end if;
    if v_basis is null and v_pending_ends is not null then
      v_basis := 'provisional_payment';
      v_ends := v_pending_ends;
    end if;
  end if;
  return jsonb_build_object(
    'allowed', v_basis is not null,
    'unlimited', v_basis is not null,
    'basis', coalesce(v_basis, 'payment_required'),
    'track', 'bar_feels',
    'entitlementEndsAt', v_ends
  );
end;
$function$;

revoke all on function private.astra_simulator_entitlement(uuid)
  from public, anon, authenticated;
grant execute on function private.astra_simulator_entitlement(uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- 5. Self-verification before commit
-- ---------------------------------------------------------------------------

do $verify_early_renewal$
declare
  v_v3 text := pg_catalog.pg_get_functiondef('public.phase4_create_payment_request_v3(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure);
  v_v4 text := pg_catalog.pg_get_functiondef('public.phase4_create_payment_request_v4(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure);
  v_adm text := pg_catalog.pg_get_functiondef('public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure);
begin
  if position('early-renewal-auto-stack-v1' in v_v3) = 0 then
    raise exception 'Verification failed: early-renewal-auto-stack-v1 missing in v3';
  end if;
  if position('early-renewal-auto-stack-v1' in v_v4) = 0 then
    raise exception 'Verification failed: early-renewal-auto-stack-v1 missing in v4';
  end if;
  if position('immediate-30d-approval-anchor-v2' in v_adm) = 0 then
    raise exception 'Verification failed: immediate-30d-approval-anchor-v2 missing in phase4_admin_review_payment';
  end if;
end;
$verify_early_renewal$;

commit;
