-- Local/isolated rollback for 20261214120000_legal_global_modal.sql.
-- Do not execute against production without explicit approval for rollback.

drop function if exists public.legal_record_authenticated_acceptance(uuid, uuid, text, text, text, text);
drop function if exists public.legal_get_pending_requirements();

delete from public.legal_document_rules
where document_id = (
  select id from public.legal_documents where document_key = 'hiddenroom-membership-terms'
);

delete from public.legal_document_versions
where document_id = (
  select id from public.legal_documents where document_key = 'hiddenroom-membership-terms'
);

delete from public.legal_documents
where document_key = 'hiddenroom-membership-terms';
