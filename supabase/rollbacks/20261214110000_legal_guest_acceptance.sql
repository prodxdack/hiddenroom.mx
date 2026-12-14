-- Reviewed rollback for 20261214110000_legal_guest_acceptance.sql.
-- Run only in an isolated/local environment after confirming no later
-- migration depends on these objects. Do not run against production without
-- explicit approval and a recovery plan.

drop trigger if exists legal_guest_acceptances_immutable on public.legal_guest_acceptances;
drop trigger if exists legal_acceptances_immutable on public.legal_acceptances;

drop function if exists public.legal_claim_guest_acceptance(text);
drop function if exists public.legal_record_guest_acceptance(uuid, uuid, text, text, text, text);
drop function if exists public.legal_get_guest_requirements(text, text);
drop function if exists public.legal_lock_guest_acceptance();
drop function if exists public.legal_lock_acceptance_history();

alter table if exists public.legal_acceptances
  drop constraint if exists legal_acceptances_guest_source_fk;
alter table if exists public.legal_acceptances
  drop column if exists source_guest_acceptance_id,
  drop column if exists guest_accepted_at;

drop table if exists public.legal_guest_acceptances;

delete from public.legal_document_rules
where document_id in (
  select id from public.legal_documents
  where document_key in ('hiddenroom-terms', 'hiddenroom-privacy', 'beatstore-producer-terms')
);

delete from public.legal_document_versions
where document_id in (
  select id from public.legal_documents
  where document_key in ('hiddenroom-terms', 'hiddenroom-privacy', 'beatstore-producer-terms')
);

delete from public.legal_documents
where document_key in ('hiddenroom-terms', 'hiddenroom-privacy', 'beatstore-producer-terms');
