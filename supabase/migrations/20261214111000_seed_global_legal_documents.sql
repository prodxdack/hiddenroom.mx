-- Register the existing public legal PDFs without copying their contents into
-- the database. The URLs and SHA-256 values identify the exact files.

do $$
declare
  v_global_terms uuid := '00000000-0000-4000-8000-000000000a01';
  v_privacy uuid := '00000000-0000-4000-8000-000000000a02';
  v_beatstore uuid := '00000000-0000-4000-8000-000000000a03';
begin
  insert into public.legal_documents (id, document_key, name, description, document_type, status)
  values
    (v_global_terms, 'hiddenroom-terms', 'Términos y condiciones de uso de Hidden Room', 'Condiciones generales aplicables al uso de Hidden Room.', 'terms', 'published'),
    (v_privacy, 'hiddenroom-privacy', 'Aviso y política de privacidad de Hidden Room', 'Información sobre el tratamiento de datos personales en Hidden Room.', 'policy', 'published'),
    (v_beatstore, 'beatstore-producer-terms', 'Términos y condiciones de Beat Store', 'Condiciones aplicables a productores de Beat Store.', 'contract', 'published')
  on conflict (document_key) do update
    set name = excluded.name,
        description = excluded.description,
        document_type = excluded.document_type,
        status = excluded.status;

  select id into v_global_terms from public.legal_documents where document_key = 'hiddenroom-terms';
  select id into v_privacy from public.legal_documents where document_key = 'hiddenroom-privacy';
  select id into v_beatstore from public.legal_documents where document_key = 'beatstore-producer-terms';

  insert into public.legal_document_versions (
    id, document_id, version_label, storage_path, mime_type,
    content_sha256, status, published_at, effective_from, requires_reacceptance
  ) values
    (
      '00000000-0000-4000-8000-000000000a11', v_global_terms, '1.0',
      'https://cloud.mysauth.com/api/public-docs/file?name=15111%20T%C3%A9rminos%20y%20Condiciones%20de%20Uso%20HIDDENROOM.MX.pdf&mode=view',
      'application/pdf', '94634540974c1d9d7f4bf3ff1d84eb8c92b4e9db9f2244ba6b68081886b0ca1c',
      'published', now(), now(), true
    ),
    (
      '00000000-0000-4000-8000-000000000a12', v_privacy, '1.0',
      'https://cloud.mysauth.com/api/public-docs/file?name=15112%20Aviso%20y%20Pol%C3%ADtica%20de%20Privacidad%20HIDDENROOM.MX.pdf&mode=view',
      'application/pdf', '7fded647ef4558cb045353aa0e4f58803cff2356e659b4c5416097acd2983ba3',
      'published', now(), now(), true
    ),
    (
      '00000000-0000-4000-8000-000000000a13', v_beatstore, '1.1',
      'https://cloud.mysauth.com/api/public-docs/file?name=15111%20T%C3%A9rminos%20y%20Condiciones%20de%20Uso%20Beat%20Store.pdf&mode=view',
      'application/pdf', '4b860b4aa15345ba481680c92ad93bf3389e0a320142b2bcc2bf14cde6c6088e',
      'published', now(), now(), true
    )
  on conflict (document_id, version_label) do nothing;

  insert into public.legal_document_rules (
    document_id, module_key, action_key, role_key, account_type, is_required, is_active
  ) values
    (v_global_terms, 'global', 'site_access', '*', null, true, true),
    (v_privacy, 'global', 'site_access', '*', null, true, true),
    (v_beatstore, 'beatstore', 'publish_beat', '*', null, true, true)
  on conflict (document_id, module_key, action_key, role_key, account_type) do update
    set is_required = excluded.is_required,
        is_active = excluded.is_active;
end;
$$;
