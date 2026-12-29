-- Immediate full 30-day unlimited access upon valid payment-proof upload.
-- Owner policy (2026-12-29):
-- 1. Any authenticated user (first-time or returning) who submits a valid
--    payment proof for the active open plan receives immediate full unlimited
--    access for the full plan term (30 days = 720 hours) across every feature
--    (Practice, Syllabus-Based Review including Reveal Answer, Bar Exam
--    Simulation, Unlimited Bar Forecast, Doctrines, and Pedro).
-- 2. Manual review in /admin/#payments remains a post-audit verification and
--    revocation safeguard (approving records the official receipt and verified
--    subscription anchored to the immediate-access start without double-granting
--    an extra 30 days; rejecting immediately revokes provisional access).
-- 3. Expired unreviewed pending requests no longer block renewal uploads.
-- 4. Adds 'complimentary' to Bar Exam Simulation and Bar Forecast subscription
--    source whitelists.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- ---------------------------------------------------------------------------
-- 0. Relax table check constraint from rigid 24h window to full plan terms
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
      and provisional_access_expires_at <= provisional_access_started_at + interval '366 days'
    )
  );

-- ---------------------------------------------------------------------------
-- 1. Immediate full-term provisional access on proof upload (v3 & v4)
-- ---------------------------------------------------------------------------

create or replace function public.phase4_create_payment_request_v3(
  p_user_id uuid,
  p_plan_version_id uuid,
  p_payment_channel_version_id uuid,
  p_proof_bucket text,
  p_proof_path text,
  p_proof_mime_type text,
  p_proof_size_bytes bigint,
  p_proof_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_revision public.pricing_revisions%rowtype;
  v_plan public.pricing_plan_versions%rowtype;
  v_channel public.pricing_payment_channel_versions%rowtype;
  v_request public.payment_requests%rowtype;
  v_request_key text;
  v_provisional_start timestamptz;
  v_provisional_end timestamptz;
begin
  -- immediate-30d-proof-v1 / astra-late-proof-v3-compat-v1
  if p_user_id is null or not exists (
    select 1
    from auth.users u
    where u.id = p_user_id
      and coalesce(u.is_anonymous, false) = false
  ) then
    raise exception 'Authenticated user required';
  end if;
  if p_plan_version_id is null or p_payment_channel_version_id is null then
    raise exception 'Plan and payment method are required';
  end if;

  v_request_key := 'pricingv3_' || substr(encode(extensions.digest(
    p_user_id::text || '|' || p_plan_version_id::text || '|'
      || p_payment_channel_version_id::text || '|'
      || lower(coalesce(p_proof_sha256, '')),
    'sha256'
  ), 'hex'), 1, 54);

  select r.* into v_request
  from public.payment_requests r
  where r.request_key = v_request_key;
  if v_request.id is not null then
    if public.phase4_payment_offer_review(v_request)->>'lateOfferProof' = 'true' then
      raise exception 'PAYMENT_PROOF_SAVED_FOR_REVIEW: This payment proof has already been submitted and is saved for historical offer review';
    end if;
    if v_request.user_id <> p_user_id
       or v_request.pricing_plan_version_id <> p_plan_version_id
       or v_request.pricing_payment_channel_version_id <> p_payment_channel_version_id
       or v_request.payment_evidence_mode <> 'proof_only' then
      raise exception 'Payment request key conflict';
    end if;
    return jsonb_build_object(
      'id', v_request.id,
      'status', v_request.status,
      'pricingRevisionId', v_request.pricing_revision_id,
      'planVersionId', v_request.pricing_plan_version_id,
      'paymentChannelVersionId', v_request.pricing_payment_channel_version_id,
      'planCode', v_request.plan_code,
      'planName', v_request.trusted_plan_name,
      'amountPhp', v_request.trusted_amount_php,
      'amountCentavos', v_request.trusted_amount_centavos,
      'currency', v_request.trusted_currency,
      'durationDays', v_request.trusted_duration_days,
      'entitlementMode', v_request.trusted_entitlement_mode,
      'fixedEndsAt', v_request.trusted_fixed_ends_at,
      'submittedAt', v_request.submitted_at,
      'proofObjectPath', v_request.proof_object_path,
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
      'provisionalGrantReused', v_request.provisional_access_started_at is null,
      'paymentEvidenceMode', 'proof_only',
      'verifiedPaidAt', v_request.paid_at,
      'verifiedPaidAtVerifiedAt', v_request.paid_at_verified_at,
      'purchasedStartsAt', v_request.approved_entitlement_starts_at,
      'purchasedEndsAt', v_request.approved_entitlement_ends_at,
      'replayed', true
    ) || public.phase4_effective_payment_terms(v_request);
  end if;

  select r.* into v_revision
  from public.pricing_revisions r
  where r.state in ('published', 'scheduled')
    and r.effective_at <= v_now
  order by r.effective_at desc, r.revision_number desc
  limit 1;
  select p.* into v_plan
  from public.pricing_plan_versions p
  where p.id = p_plan_version_id
    and p.revision_id = v_revision.id;
  if v_plan.id is null
     or not v_plan.visible
     or (v_plan.display_starts_at is not null and v_now < v_plan.display_starts_at)
     or (v_plan.display_ends_at is not null and v_now >= v_plan.display_ends_at)
     or not v_plan.checkout_enabled
     or (v_plan.checkout_starts_at is not null and v_now < v_plan.checkout_starts_at)
     or (v_plan.checkout_ends_at is not null and v_now >= v_plan.checkout_ends_at) then
    raise exception 'Selected pricing plan is not open for checkout';
  end if;

  select c.* into v_channel
  from public.pricing_payment_channel_versions c
  where c.id = p_payment_channel_version_id
    and c.revision_id = v_revision.id
    and c.enabled
    and c.visible
    and (c.qr_asset_id is not null or c.qr_public_path is not null)
    and (c.plan_version_id is null or c.plan_version_id = v_plan.id)
    and (c.amount_centavos is null or c.amount_centavos = v_plan.price_centavos);
  if v_channel.id is null then
    raise exception 'Payment method is not compatible with the selected plan amount';
  end if;

  if p_proof_bucket is distinct from 'payment-proofs'
     or split_part(p_proof_path, '/', 1) <> p_user_id::text
     or p_proof_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|pdf)$'
     or p_proof_mime_type not in ('image/png', 'image/jpeg', 'application/pdf')
     or p_proof_size_bytes not between 1 and 6291456
     or lower(coalesce(p_proof_sha256, '')) !~ '^[0-9a-f]{64}$' then
    raise exception 'Payment proof metadata is invalid';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('payment:' || p_user_id::text, 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('payment-proof:' || lower(p_proof_sha256), 0)
  );
  if exists (
    select 1 from public.payment_requests r
    where r.proof_sha256 = lower(p_proof_sha256)
      and public.phase4_payment_offer_review(r)->>'lateOfferProof' = 'true'
  ) then
    raise exception 'PAYMENT_PROOF_SAVED_FOR_REVIEW: This payment proof has already been submitted and is saved for historical offer review';
  end if;

  select r.* into v_request
  from public.payment_requests r
  where r.request_key = v_request_key;
  if v_request.id is not null then
    if v_request.user_id <> p_user_id
       or v_request.pricing_plan_version_id <> p_plan_version_id
       or v_request.pricing_payment_channel_version_id <> p_payment_channel_version_id
       or v_request.payment_evidence_mode <> 'proof_only' then
      raise exception 'Payment request key conflict';
    end if;
    return jsonb_build_object(
      'id', v_request.id,
      'status', v_request.status,
      'pricingRevisionId', v_request.pricing_revision_id,
      'planVersionId', v_request.pricing_plan_version_id,
      'paymentChannelVersionId', v_request.pricing_payment_channel_version_id,
      'planCode', v_request.plan_code,
      'planName', v_request.trusted_plan_name,
      'amountPhp', v_request.trusted_amount_php,
      'amountCentavos', v_request.trusted_amount_centavos,
      'currency', v_request.trusted_currency,
      'durationDays', v_request.trusted_duration_days,
      'entitlementMode', v_request.trusted_entitlement_mode,
      'fixedEndsAt', v_request.trusted_fixed_ends_at,
      'submittedAt', v_request.submitted_at,
      'proofObjectPath', v_request.proof_object_path,
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
      'provisionalGrantReused', v_request.provisional_access_started_at is null,
      'paymentEvidenceMode', 'proof_only',
      'verifiedPaidAt', v_request.paid_at,
      'verifiedPaidAtVerifiedAt', v_request.paid_at_verified_at,
      'purchasedStartsAt', v_request.approved_entitlement_starts_at,
      'purchasedEndsAt', v_request.approved_entitlement_ends_at,
      'replayed', true
    ) || public.phase4_effective_payment_terms(v_request);
  end if;

  -- Only block if an active unexpired pending/needs_information request is
  -- currently granting access (or was just submitted within 24 hours without
  -- an active provisional window). Expired unreviewed requests never block renewal.
  if exists (
    select 1
    from public.payment_requests r
    where r.user_id = p_user_id
      and r.status in ('pending', 'needs_information')
      and (
        (
          r.provisional_access_expires_at is not null
          and r.provisional_access_expires_at > v_now
          and r.provisional_access_revoked_at is null
        )
        or (
          r.provisional_access_expires_at is null
          and r.submitted_at > v_now - interval '24 hours'
        )
      )
  ) then
    raise exception 'A payment request is already awaiting review';
  end if;

  v_provisional_start := v_now;
  v_provisional_end := case
    when v_plan.entitlement_mode = 'fixed_end' and v_plan.fixed_ends_at is not null
      then v_plan.fixed_ends_at
    else public.phase4_exact_payment_term_end(v_now, coalesce(v_plan.duration_days, 30))
  end;

  insert into public.payment_requests (
    user_id, plan_code, trusted_amount_php, payment_method, payment_date,
    transaction_reference, student_note, proof_bucket, proof_object_path,
    proof_original_name, proof_mime_type, proof_size_bytes, proof_sha256,
    request_key, provisional_access_started_at, provisional_access_expires_at,
    pricing_revision_id, pricing_plan_version_id,
    pricing_payment_channel_version_id, trusted_plan_name,
    trusted_amount_centavos, trusted_currency, trusted_duration_days,
    trusted_entitlement_mode, trusted_fixed_ends_at,
    trusted_payment_channel_label, trusted_payment_account_details,
    payment_evidence_mode
  ) values (
    p_user_id, v_plan.plan_code, v_plan.price_centavos / 100.0,
    v_channel.channel_code,
    null,
    null,
    null,
    p_proof_bucket,
    p_proof_path,
    left(pg_catalog.regexp_replace(p_proof_path, '^.*/', ''), 180),
    p_proof_mime_type,
    p_proof_size_bytes::integer,
    lower(p_proof_sha256),
    v_request_key,
    v_provisional_start,
    v_provisional_end,
    v_revision.id,
    v_plan.id,
    v_channel.id,
    v_plan.name,
    v_plan.price_centavos,
    v_plan.currency,
    v_plan.duration_days,
    v_plan.entitlement_mode,
    v_plan.fixed_ends_at,
    v_channel.label,
    v_channel.account_details,
    'proof_only'
  ) returning * into v_request;

  insert into public.payment_request_history (
    payment_request_id, actor_user_id, action, previous_status, new_status,
    reason, request_key, metadata
  ) values (
    v_request.id,
    p_user_id,
    'submitted',
    null,
    'pending',
    'Student submitted payment proof; immediate full-term access granted pending post-audit verification.',
    left(v_request_key, 96) || '_history',
    jsonb_build_object(
      'pricingRevisionId', v_revision.id,
      'planVersionId', v_plan.id,
      'paymentChannelVersionId', v_channel.id,
      'amountCentavos', v_plan.price_centavos,
      'paymentEvidenceMode', 'proof_only',
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at
    )
  );
  insert into public.outbound_notifications (
    notification_type, recipient_mailbox, subject, secure_admin_path,
    related_resource_type, related_resource_id
  ) values (
    'payment_submitted',
    'premium@duediligence.ph',
    'Due Diligence plan payment verification request',
    '/admin/payments?request=' || v_request.id::text,
    'payment_request',
    v_request.id
  );

  return jsonb_build_object(
    'id', v_request.id,
    'status', v_request.status,
    'pricingRevisionId', v_revision.id,
    'planVersionId', v_plan.id,
    'paymentChannelVersionId', v_channel.id,
    'planCode', v_plan.plan_code,
    'planName', v_plan.name,
    'amountPhp', v_request.trusted_amount_php,
    'amountCentavos', v_plan.price_centavos,
    'currency', v_plan.currency,
    'durationDays', v_plan.duration_days,
    'entitlementMode', v_plan.entitlement_mode,
    'fixedEndsAt', v_plan.fixed_ends_at,
    'submittedAt', v_request.submitted_at,
    'proofObjectPath', v_request.proof_object_path,
    'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
    'provisionalGrantReused', false,
    'paymentEvidenceMode', 'proof_only',
    'verifiedPaidAt', null,
    'verifiedPaidAtVerifiedAt', null,
    'purchasedStartsAt', null,
    'purchasedEndsAt', null,
    'replayed', false
  ) || public.phase4_effective_payment_terms(v_request);
exception
  when unique_violation then
    if exists (
      select 1
      from public.payment_requests r
      where r.payment_method = v_channel.channel_code
        and r.payment_evidence_mode = 'proof_only'
        and r.proof_sha256 = lower(p_proof_sha256)
    ) then
      raise exception 'This payment proof has already been submitted';
    end if;
    raise;
end;
$$;

create or replace function public.phase4_create_payment_request_v4(
  p_user_id uuid,
  p_plan_version_id uuid,
  p_payment_channel_version_id uuid,
  p_proof_bucket text,
  p_proof_path text,
  p_proof_mime_type text,
  p_proof_size_bytes bigint,
  p_proof_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_revision public.pricing_revisions%rowtype;
  v_plan public.pricing_plan_versions%rowtype;
  v_channel public.pricing_payment_channel_versions%rowtype;
  v_request public.payment_requests%rowtype;
  v_request_key text;
  v_offer jsonb;
  v_late_review boolean := false; -- astra-late-proof-intake-v1 / immediate-30d-proof-v1
  v_provisional_start timestamptz;
  v_provisional_end timestamptz;
begin
  if p_user_id is null or not exists (
    select 1
    from auth.users u
    where u.id = p_user_id
      and coalesce(u.is_anonymous, false) = false
  ) then
    raise exception 'Authenticated user required';
  end if;
  if p_plan_version_id is null or p_payment_channel_version_id is null then
    raise exception 'Plan and payment method are required';
  end if;

  v_request_key := 'pricingv3_' || substr(encode(extensions.digest(
    p_user_id::text || '|' || p_plan_version_id::text || '|'
      || p_payment_channel_version_id::text || '|'
      || lower(coalesce(p_proof_sha256, '')),
    'sha256'
  ), 'hex'), 1, 54);

  select r.* into v_request
  from public.payment_requests r
  where r.request_key = v_request_key;
  if v_request.id is not null then
    if v_request.user_id <> p_user_id
       or v_request.pricing_plan_version_id <> p_plan_version_id
       or v_request.pricing_payment_channel_version_id <> p_payment_channel_version_id
       or v_request.payment_evidence_mode <> 'proof_only' then
      raise exception 'Payment request key conflict';
    end if;
    return jsonb_build_object(
      'id', v_request.id,
      'status', v_request.status,
      'pricingRevisionId', v_request.pricing_revision_id,
      'planVersionId', v_request.pricing_plan_version_id,
      'paymentChannelVersionId', v_request.pricing_payment_channel_version_id,
      'planCode', v_request.plan_code,
      'planName', v_request.trusted_plan_name,
      'amountPhp', v_request.trusted_amount_php,
      'amountCentavos', v_request.trusted_amount_centavos,
      'currency', v_request.trusted_currency,
      'durationDays', v_request.trusted_duration_days,
      'entitlementMode', v_request.trusted_entitlement_mode,
      'fixedEndsAt', v_request.trusted_fixed_ends_at,
      'submittedAt', v_request.submitted_at,
      'proofObjectPath', v_request.proof_object_path,
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
      'provisionalGrantReused', v_request.provisional_access_started_at is null,
      'paymentEvidenceMode', 'proof_only',
      'verifiedPaidAt', v_request.paid_at,
      'verifiedPaidAtVerifiedAt', v_request.paid_at_verified_at,
      'purchasedStartsAt', v_request.approved_entitlement_starts_at,
      'purchasedEndsAt', v_request.approved_entitlement_ends_at,
      'replayed', true
    ) || public.phase4_effective_payment_terms(v_request);
  end if;

  v_offer := public.phase4_payment_offer_window(p_plan_version_id, p_payment_channel_version_id, v_now);
  if v_offer is null then
    raise exception 'Selected pricing plan is not open for checkout';
  end if;
  select * into v_plan from public.pricing_plan_versions where id = p_plan_version_id;
  select * into v_revision from public.pricing_revisions where id = v_plan.revision_id;
  select * into v_channel from public.pricing_payment_channel_versions where id = p_payment_channel_version_id;
  v_late_review := (v_offer->>'late')::boolean;

  if p_proof_bucket is distinct from 'payment-proofs'
     or split_part(p_proof_path, '/', 1) <> p_user_id::text
     or p_proof_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|pdf)$'
     or p_proof_mime_type not in ('image/png', 'image/jpeg', 'application/pdf')
     or p_proof_size_bytes not between 1 and 6291456
     or lower(coalesce(p_proof_sha256, '')) !~ '^[0-9a-f]{64}$' then
    raise exception 'Payment proof metadata is invalid';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('payment:' || p_user_id::text, 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('payment-proof:' || lower(p_proof_sha256), 0)
  );

  select r.* into v_request
  from public.payment_requests r
  where r.request_key = v_request_key;
  if v_request.id is not null then
    if v_request.user_id <> p_user_id
       or v_request.pricing_plan_version_id <> p_plan_version_id
       or v_request.pricing_payment_channel_version_id <> p_payment_channel_version_id
       or v_request.payment_evidence_mode <> 'proof_only' then
      raise exception 'Payment request key conflict';
    end if;
    return jsonb_build_object(
      'id', v_request.id,
      'status', v_request.status,
      'pricingRevisionId', v_request.pricing_revision_id,
      'planVersionId', v_request.pricing_plan_version_id,
      'paymentChannelVersionId', v_request.pricing_payment_channel_version_id,
      'planCode', v_request.plan_code,
      'planName', v_request.trusted_plan_name,
      'amountPhp', v_request.trusted_amount_php,
      'amountCentavos', v_request.trusted_amount_centavos,
      'currency', v_request.trusted_currency,
      'durationDays', v_request.trusted_duration_days,
      'entitlementMode', v_request.trusted_entitlement_mode,
      'fixedEndsAt', v_request.trusted_fixed_ends_at,
      'submittedAt', v_request.submitted_at,
      'proofObjectPath', v_request.proof_object_path,
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
      'provisionalGrantReused', v_request.provisional_access_started_at is null,
      'paymentEvidenceMode', 'proof_only',
      'verifiedPaidAt', v_request.paid_at,
      'verifiedPaidAtVerifiedAt', v_request.paid_at_verified_at,
      'purchasedStartsAt', v_request.approved_entitlement_starts_at,
      'purchasedEndsAt', v_request.approved_entitlement_ends_at,
      'replayed', true
    ) || public.phase4_effective_payment_terms(v_request);
  end if;

  if exists (
    select 1 from public.payment_requests r
    where r.proof_sha256 = lower(p_proof_sha256)
      and (v_late_review or public.phase4_payment_offer_review(r)->>'lateOfferProof' = 'true')
  ) then
    raise exception 'This payment proof has already been submitted';
  end if;

  -- Only block if an active unexpired pending/needs_information request is
  -- currently granting access (or was just submitted within 24 hours without
  -- an active provisional window). Expired unreviewed requests never block renewal.
  if exists (
    select 1
    from public.payment_requests r
    where r.user_id = p_user_id
      and r.status in ('pending', 'needs_information')
      and (
        (
          r.provisional_access_expires_at is not null
          and r.provisional_access_expires_at > v_now
          and r.provisional_access_revoked_at is null
        )
        or (
          r.provisional_access_expires_at is null
          and r.submitted_at > v_now - interval '24 hours'
        )
      )
  ) then
    raise exception 'A payment request is already awaiting review';
  end if;

  if not v_late_review then
    v_provisional_start := v_now;
    v_provisional_end := case
      when v_plan.entitlement_mode = 'fixed_end' and v_plan.fixed_ends_at is not null
        then v_plan.fixed_ends_at
      else public.phase4_exact_payment_term_end(v_now, coalesce(v_plan.duration_days, 30))
    end;
  end if;

  insert into public.payment_requests (
    status, user_id, plan_code, trusted_amount_php, payment_method, payment_date,
    transaction_reference, student_note, proof_bucket, proof_object_path,
    proof_original_name, proof_mime_type, proof_size_bytes, proof_sha256,
    request_key, provisional_access_started_at, provisional_access_expires_at,
    pricing_revision_id, pricing_plan_version_id,
    pricing_payment_channel_version_id, trusted_plan_name,
    trusted_amount_centavos, trusted_currency, trusted_duration_days,
    trusted_entitlement_mode, trusted_fixed_ends_at,
    trusted_payment_channel_label, trusted_payment_account_details,
    payment_evidence_mode
  ) values (
    case when v_late_review then 'needs_information' else 'pending' end,
    p_user_id, v_plan.plan_code, v_plan.price_centavos / 100.0,
    v_channel.channel_code,
    null,
    null,
    null,
    p_proof_bucket,
    p_proof_path,
    left(pg_catalog.regexp_replace(p_proof_path, '^.*/', ''), 180),
    p_proof_mime_type,
    p_proof_size_bytes::integer,
    lower(p_proof_sha256),
    v_request_key,
    v_provisional_start,
    v_provisional_end,
    v_revision.id,
    v_plan.id,
    v_channel.id,
    v_plan.name,
    v_plan.price_centavos,
    v_plan.currency,
    v_plan.duration_days,
    v_plan.entitlement_mode,
    v_plan.fixed_ends_at,
    v_channel.label,
    v_channel.account_details,
    'proof_only'
  ) returning * into v_request;

  insert into public.payment_request_history (
    payment_request_id, actor_user_id, action, previous_status, new_status,
    reason, request_key, metadata
  ) values (
    v_request.id,
    p_user_id,
    'submitted',
    null,
    v_request.status,
    case when v_late_review
      then 'Late payment proof retained for offer review; no provisional or paid access granted.'
      else 'Student submitted payment proof; immediate full-term access granted pending post-audit verification.' end,
    left(v_request_key, 96) || '_history',
    jsonb_build_object(
      'pricingRevisionId', v_revision.id,
      'planVersionId', v_plan.id,
      'paymentChannelVersionId', v_channel.id,
      'amountCentavos', v_plan.price_centavos,
      'offerReview', case when v_late_review then v_offer || jsonb_build_object(
        'reason', 'late_first_submission',
        'receivedAt', v_now,
        'activeRevisionId', (
          select r.id from public.pricing_revisions r
          where r.state in ('published', 'scheduled') and r.effective_at <= v_now
          order by r.effective_at desc, r.revision_number desc limit 1
        )
      ) else null end,
      'paymentEvidenceMode', 'proof_only',
      'provisionalAccessExpiresAt', v_request.provisional_access_expires_at
    )
  );
  insert into public.outbound_notifications (
    notification_type, recipient_mailbox, subject, secure_admin_path,
    related_resource_type, related_resource_id
  ) values (
    'payment_submitted',
    'premium@duediligence.ph',
    'Due Diligence plan payment verification request',
    '/admin/payments?request=' || v_request.id::text,
    'payment_request',
    v_request.id
  );

  return jsonb_build_object(
    'id', v_request.id,
    'status', v_request.status,
    'pricingRevisionId', v_revision.id,
    'planVersionId', v_plan.id,
    'paymentChannelVersionId', v_channel.id,
    'planCode', v_plan.plan_code,
    'planName', v_plan.name,
    'amountPhp', v_request.trusted_amount_php,
    'amountCentavos', v_plan.price_centavos,
    'currency', v_plan.currency,
    'durationDays', v_plan.duration_days,
    'entitlementMode', v_plan.entitlement_mode,
    'fixedEndsAt', v_plan.fixed_ends_at,
    'submittedAt', v_request.submitted_at,
    'proofObjectPath', v_request.proof_object_path,
    'provisionalAccessExpiresAt', v_request.provisional_access_expires_at,
    'provisionalGrantReused', false,
    'paymentEvidenceMode', 'proof_only',
    'verifiedPaidAt', null,
    'verifiedPaidAtVerifiedAt', null,
    'purchasedStartsAt', null,
    'purchasedEndsAt', null,
    'replayed', false
  ) || public.phase4_effective_payment_terms(v_request);
exception
  when unique_violation then
    if exists (
      select 1
      from public.payment_requests r
      where r.payment_method = v_channel.channel_code
        and r.payment_evidence_mode = 'proof_only'
        and r.proof_sha256 = lower(p_proof_sha256)
    ) then
      raise exception 'This payment proof has already been submitted';
    end if;
    raise;
end;
$$;

revoke all on function public.phase4_create_payment_request_v3(
  uuid, uuid, uuid, text, text, text, bigint, text
) from public, anon, authenticated;
grant execute on function public.phase4_create_payment_request_v3(
  uuid, uuid, uuid, text, text, text, bigint, text
) to service_role;

revoke all on function public.phase4_create_payment_request_v4(
  uuid, uuid, uuid, text, text, text, bigint, text
) from public, anon, authenticated;
grant execute on function public.phase4_create_payment_request_v4(
  uuid, uuid, uuid, text, text, text, bigint, text
) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Bar Exam Simulation: remove 24-hour cap + whitelist 'complimentary'
-- ---------------------------------------------------------------------------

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
    if v_basis is null then
      select 'founding_beta', b.expires_at into v_basis, v_ends
      from public.free_beta_access b
      where b.user_id = p_user_id
        and b.enabled
        and b.access_program = 'founding_beta_2026'
        and (b.expires_at is null or b.expires_at > v_now)
      limit 1;
    end if;
    if v_basis is null then
      select 'provisional_payment', p.provisional_access_expires_at into v_basis, v_ends
      from public.payment_requests p
      where p.user_id = p_user_id
        and p.status in ('pending', 'needs_information')
        and p.provisional_access_started_at is not null
        and p.provisional_access_expires_at > v_now
        and p.provisional_access_revoked_at is null
        and nullif(btrim(p.proof_object_path), '') is not null
      order by p.provisional_access_expires_at desc
      limit 1;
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
-- 3. Unlimited Bar Forecast: whitelist 'complimentary' alongside active proofs
-- ---------------------------------------------------------------------------

create or replace function public.dd2026_bar_forecast_access_allowed(
  p_actor_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := statement_timestamp();
begin
  if p_actor_user_id is null then
    return false;
  end if;
  if public.dd2026_is_admin(p_actor_user_id) then
    return true;
  end if;

  if exists (
    select 1
    from public.free_beta_access beta_access
    where beta_access.user_id = p_actor_user_id
      and beta_access.enabled
      and beta_access.access_program = 'founding_beta_2026'
      and (
        beta_access.expires_at is null
        or beta_access.expires_at > v_now
      )
  ) then
    return true;
  end if;

  if exists (
    select 1
    from public.subscriptions subscription_row
    where subscription_row.user_id = p_actor_user_id
      and subscription_row.status = 'active'
      and subscription_row.source in ('manual_payment', 'admin_adjustment', 'migration', 'complimentary')
      and subscription_row.starts_at is not null
      and subscription_row.starts_at <= v_now
      and (
        subscription_row.expires_at is null
        or subscription_row.expires_at > v_now
      )
  ) then
    return true;
  end if;

  return exists (
    select 1
    from public.payment_requests payment_request
    where payment_request.user_id = p_actor_user_id
      and payment_request.status in ('pending', 'needs_information')
      and payment_request.provisional_access_started_at is not null
      and payment_request.provisional_access_expires_at > v_now
      and payment_request.provisional_access_revoked_at is null
  );
end;
$$;

revoke all on function public.dd2026_bar_forecast_access_allowed(uuid)
  from public, anon, authenticated;
grant execute on function public.dd2026_bar_forecast_access_allowed(uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- 4. Syllabus-Based Review Reveal Answer: allow immediate 'provisional_payment'
-- ---------------------------------------------------------------------------

alter table public.examination_attempts_multi
  drop constraint if exists examination_attempt_review_release_provenance_check;

alter table public.examination_attempts_multi
  add constraint examination_attempt_review_release_provenance_check check (
    (
      review_material_release_authorized_at is null
      and review_material_release_access_basis is null
      and review_material_release_access_allowed is null
      and review_material_release_access_unlimited is null
      and review_material_release_entitlement_ends_at is null
      and review_material_release_policy_version is null
    )
    or
    (
      review_material_revealed_at is not null
      and review_material_release_authorized_at is not null
      and review_material_release_access_allowed is true
      and review_material_release_access_unlimited is true
      and review_material_release_access_basis in (
        'super_admin',
        'founder_admin',
        'founding_beta',
        'early_access',
        'paid_subscription',
        'provisional_payment'
      )
      and review_material_release_policy_version =
        'subject-review-unlimited-v1-2026-08-26'
    )
  );

do $update_syllabus_reveal$
declare
  v_def text;
begin
  v_def := replace(pg_catalog.pg_get_functiondef(
    'public.subject_matter_review_release_authorized(uuid,uuid)'::regprocedure
  ), chr(13), '');
  if position('''provisional_payment''' in v_def) = 0 then
    if position('''paid_subscription''' in v_def) = 0 then
      raise exception 'subject_matter_review_release_authorized anchor changed';
    end if;
    execute replace(
      v_def,
      '''paid_subscription''',
      '''paid_subscription'', ''provisional_payment'''
    );
  end if;

  v_def := replace(pg_catalog.pg_get_functiondef(
    'public.subject_matter_reveal_review(uuid,uuid)'::regprocedure
  ), chr(13), '');
  if position('''provisional_payment''' in v_def) = 0 then
    if position('''paid_subscription''' in v_def) = 0 then
      raise exception 'subject_matter_reveal_review anchor changed';
    end if;
    execute replace(
      v_def,
      '''paid_subscription''',
      '''paid_subscription'', ''provisional_payment'''
    );
  end if;
end;
$update_syllabus_reveal$;

-- ---------------------------------------------------------------------------
-- 5. Admin approval: anchor to immediate-access start (prevent double 30 days)
-- ---------------------------------------------------------------------------

do $update_admin_review_anchor$
declare
  v_def text;
  v_target text := 'v_term_start := case when v_activation_anchor then v_now else v_paid_at end;';
  v_replacement text := $sql$-- immediate-30d-approval-anchor-v1
    v_term_start := case
      when v_activation_anchor
        and v_payment.provisional_access_started_at is not null
        and v_payment.provisional_access_revoked_at is null
        and v_payment.provisional_access_expires_at = public.phase4_exact_payment_term_end(
          v_payment.provisional_access_started_at, v_duration
        )
        then v_payment.provisional_access_started_at
      when v_activation_anchor then v_now
      else v_paid_at
    end;$sql$;
begin
  v_def := replace(pg_catalog.pg_get_functiondef(
    'public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure
  ), chr(13), '');
  if position('immediate-30d-approval-anchor-v1' in v_def) > 0 then
    return;
  end if;
  if position(v_target in v_def) = 0 then
    raise exception 'phase4_admin_review_payment v_term_start anchor changed';
  end if;
  execute replace(v_def, v_target, v_replacement);
end;
$update_admin_review_anchor$;

-- ---------------------------------------------------------------------------
-- 6. Self-verification before commit
-- ---------------------------------------------------------------------------

do $verify_immediate_30d$
declare
  v_v4 text := pg_catalog.pg_get_functiondef('public.phase4_create_payment_request_v4(uuid,uuid,uuid,text,text,text,bigint,text)'::regprocedure);
  v_sim text := pg_catalog.pg_get_functiondef('private.astra_simulator_entitlement(uuid)'::regprocedure);
  v_rev text := pg_catalog.pg_get_functiondef('public.subject_matter_reveal_review(uuid,uuid)'::regprocedure);
  v_adm text := pg_catalog.pg_get_functiondef('public.phase4_admin_review_payment(uuid,uuid,jsonb,text,text)'::regprocedure);
begin
  if position('v_prior_provisional' in v_v4) > 0 then
    raise exception 'Verification failed: v_prior_provisional still present in v4';
  end if;
  if position('phase4_exact_payment_term_end' in v_v4) = 0 then
    raise exception 'Verification failed: full-term provisional expiry missing in v4';
  end if;
  if position('interval ''24 hours''' in v_sim) > 0 then
    raise exception 'Verification failed: 24-hour cap still present in astra_simulator_entitlement';
  end if;
  if position('''provisional_payment''' in v_rev) = 0 then
    raise exception 'Verification failed: provisional_payment missing in subject_matter_reveal_review';
  end if;
  if position('immediate-30d-approval-anchor-v1' in v_adm) = 0 then
    raise exception 'Verification failed: approval anchor update missing in phase4_admin_review_payment';
  end if;
end;
$verify_immediate_30d$;

commit;
