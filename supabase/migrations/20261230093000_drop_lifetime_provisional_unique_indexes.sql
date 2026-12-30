-- Drop legacy one-provisional-per-lifetime unique indexes on payment_requests
-- so returning subscribers can upload renewal proofs and receive immediate
-- 30-day access on every renewal cycle without triggering 23505 unique errors.
-- Caught during the 7-scenario live rollback-only stress test (2026-12-30).

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

drop index if exists public.payment_requests_one_provisional_per_user_uidx;
drop index if exists public.payment_requests_one_early_provisional_per_user_uidx;

-- Fast non-unique partial index supporting active immediate-access lookups
-- across Core Access, Bar Exam Simulation, Syllabus Review, and Bar Forecast.
create index if not exists payment_requests_active_provisional_user_idx
  on public.payment_requests (user_id, provisional_access_expires_at desc)
  where status in ('pending', 'needs_information')
    and provisional_access_started_at is not null
    and provisional_access_revoked_at is null;

do $verify_provisional_indexes$
begin
  if exists (
    select 1
    from pg_catalog.pg_indexes
    where schemaname = 'public'
      and tablename = 'payment_requests'
      and indexname in (
        'payment_requests_one_provisional_per_user_uidx',
        'payment_requests_one_early_provisional_per_user_uidx'
      )
  ) then
    raise exception 'Verification failed: legacy lifetime provisional unique index still exists';
  end if;
end;
$verify_provisional_indexes$;

commit;
