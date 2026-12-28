-- Public reporting view security contract. Synthetic identities only.
begin;
select plan(55);

select ok((select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.hr_event_transactions_clean'::regclass), 'event finance view invokes as caller');
select ok((select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.membership_dashboard'::regclass), 'membership view invokes as caller');
select ok((select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.predictor_leaderboard'::regclass), 'predictor leaderboard invokes as caller');
select ok((select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.users_safe'::regclass), 'safe users view invokes as caller');

select ok(not has_table_privilege('anon', 'public.hr_event_transactions_clean', 'SELECT'), 'anon cannot read event finance view');
select ok(not has_table_privilege('anon', 'public.membership_dashboard', 'SELECT'), 'anon cannot read membership view');
select ok(not has_table_privilege('anon', 'public.predictor_leaderboard', 'SELECT'), 'anon cannot read predictor leaderboard');
select ok(not has_table_privilege('anon', 'public.users_safe', 'SELECT'), 'anon cannot read users view');

select ok(has_table_privilege('authenticated', 'public.hr_event_transactions_clean', 'SELECT'), 'signed-in users can query event finance view subject to RLS');
select ok(has_table_privilege('authenticated', 'public.membership_dashboard', 'SELECT'), 'signed-in users can query membership view subject to RLS');
select ok(has_table_privilege('authenticated', 'public.predictor_leaderboard', 'SELECT'), 'signed-in users can query leaderboard subject to RLS');
select ok(has_table_privilege('authenticated', 'public.users_safe', 'SELECT'), 'signed-in users can query safe users view subject to RLS');

select ok(not has_table_privilege('authenticated', 'public.hr_event_transactions_clean', 'UPDATE'), 'event finance view is read only');
select ok(not has_table_privilege('authenticated', 'public.membership_dashboard', 'INSERT'), 'membership view is read only');
select ok(not has_table_privilege('authenticated', 'public.predictor_leaderboard', 'DELETE'), 'leaderboard is read only');
select ok(not has_table_privilege('authenticated', 'public.users_safe', 'UPDATE'), 'users view is read only');
select ok(not has_function_privilege('anon', 'public.sync_ig_contest_benefits_for_user(text,text,text,text)', 'EXECUTE'), 'anon cannot directly invoke ticket synchronization');
select ok(not has_function_privilege('authenticated', 'public.sync_ig_contest_benefits_for_user(text,text,text,text)', 'EXECUTE'), 'authenticated users cannot directly invoke ticket synchronization');
select ok(not has_function_privilege('anon', 'public.email_is_registered(text)', 'EXECUTE'), 'anon cannot enumerate registered emails');
select ok(not has_function_privilege('authenticated', 'public.email_is_registered(text)', 'EXECUTE'), 'authenticated users cannot enumerate registered emails');
select ok(not has_function_privilege('anon', 'public.has_ticket_permission(text,uuid)', 'EXECUTE'), 'anon cannot inspect ticket permission assignments');
select ok(has_function_privilege('authenticated', 'public.has_ticket_permission(text,uuid)', 'EXECUTE'), 'signed-in ticket policies retain their permission helper');
select ok(not has_function_privilege('anon', 'public.has_scrum_event_permission(text,uuid,uuid)', 'EXECUTE'), 'anon cannot inspect event scrum permissions');
select ok(has_function_privilege('authenticated', 'public.has_scrum_event_permission(text,uuid,uuid)', 'EXECUTE'), 'signed-in task policies retain their event permission helper');
select ok(not has_function_privilege('anon', 'public.predictor_prediction_exists(uuid,uuid)', 'EXECUTE'), 'anon cannot inspect another users prediction status');
select ok(has_function_privilege('authenticated', 'public.predictor_prediction_exists(uuid,uuid)', 'EXECUTE'), 'signed-in predictor RLS retains its prediction existence helper');
select ok(not has_function_privilege('anon', 'public.delete_ticket_batch(text,integer,integer)', 'EXECUTE'), 'anon cannot invoke admin ticket batch deletion');
select ok(has_function_privilege('authenticated', 'public.delete_ticket_batch(text,integer,integer)', 'EXECUTE'), 'signed-in ticket admin path retains batch deletion');
select ok(not has_function_privilege('anon', 'public.can_edit_tickets(uuid)', 'EXECUTE'), 'anon cannot invoke ticket edit permission helper');
select ok(has_function_privilege('authenticated', 'public.can_edit_tickets(uuid)', 'EXECUTE'), 'signed-in ticket RLS retains edit permission helper');
select ok(not has_function_privilege('anon', 'public.can_import_passline_tickets(uuid)', 'EXECUTE'), 'anon cannot inspect Passline import permission');
select ok(has_function_privilege('authenticated', 'public.can_import_passline_tickets(uuid)', 'EXECUTE'), 'signed-in Passline import policy retains permission helper');
select ok(not has_function_privilege('anon', 'public.has_academia_admin_permission(uuid)', 'EXECUTE'), 'anon cannot inspect Academia admin permission');
select ok(has_function_privilege('authenticated', 'public.has_academia_admin_permission(uuid)', 'EXECUTE'), 'signed-in Academia policies retain permission helper');
select ok(has_function_privilege('anon', 'public.has_media_posts_permission(uuid)', 'EXECUTE'), 'public Media read policy retains its helper');
select ok(has_function_privilege('authenticated', 'public.has_media_posts_permission(uuid)', 'EXECUTE'), 'signed-in Media policies retain permission helper');

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-8000-00000000d001', 'authenticated', 'authenticated', 'view-one@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-00000000d002', 'authenticated', 'authenticated', 'view-two@example.test', '{}'::jsonb, '{}'::jsonb, now(), now());
insert into public.users (id, user_id, display_name, email, username, roles, has_auth)
values
  ('00000000-0000-4000-8000-00000000d001', 'view-one', 'View user one', 'view-one@example.test', 'view-one', 'collaborator', true),
  ('00000000-0000-4000-8000-00000000d002', 'view-two', 'View user two', 'view-two@example.test', 'view-two', 'collaborator', true);
insert into public.hr_transactions (user_id) values
  ('00000000-0000-4000-8000-00000000d001'), ('00000000-0000-4000-8000-00000000d002');
insert into public.sessions (user_id) values
  ('00000000-0000-4000-8000-00000000d001'), ('00000000-0000-4000-8000-00000000d002');
insert into public.user_permissions (user_id, permission_key) values
  ('00000000-0000-4000-8000-00000000d001', 'tickets.view'),
  ('00000000-0000-4000-8000-00000000d002', 'tickets.edit'),
  ('00000000-0000-4000-8000-00000000d001', 'scrum.view'),
  ('00000000-0000-4000-8000-00000000d002', 'scrum.view'),
  ('00000000-0000-4000-8000-00000000d001', 'tickets.edit'),
  ('00000000-0000-4000-8000-00000000d001', 'erp.ops.input'),
  ('00000000-0000-4000-8000-00000000d001', 'academia.admin'),
  ('00000000-0000-4000-8000-00000000d001', 'media.posts'),
  ('00000000-0000-4000-8000-00000000d002', 'erp.ops.input'),
  ('00000000-0000-4000-8000-00000000d002', 'academia.admin'),
  ('00000000-0000-4000-8000-00000000d002', 'media.posts');
set local role anon;
select ok(not public.has_media_posts_permission('00000000-0000-4000-8000-00000000d001'), 'anon cannot inspect a user Media permission');
reset role;
insert into public.events (id, event_key)
values ('00000000-0000-4000-8000-00000000e001', 'SYNTHETIC');
insert into public.event_user_permissions (user_id, event_id, can_view_scrum)
values
  ('view-one', '00000000-0000-4000-8000-00000000e001', true),
  ('view-two', '00000000-0000-4000-8000-00000000e001', true);
insert into public.predictor_predictions (match_id, user_id) values
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-00000000d001'),
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-00000000d002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000d001', true);
select is((select count(*)::int from public.users_safe), 1, 'users view only returns caller row');
select is((select count(*)::int from public.hr_event_transactions_clean), 1, 'finance view respects caller RLS');
select is((select count(*)::int from public.membership_dashboard), 1, 'membership view respects caller RLS');
select is((select count(*)::int from public.predictor_leaderboard), 1, 'leaderboard respects caller RLS');
select ok(not public.can_edit_tickets('00000000-0000-4000-8000-00000000d002'), 'ticket helper rejects another users permission check');
select ok(public.can_edit_tickets('00000000-0000-4000-8000-00000000d001'), 'ticket helper allows caller permission check');
select ok(not public.can_import_passline_tickets('00000000-0000-4000-8000-00000000d002'), 'Passline helper rejects another users permission check');
select ok(public.can_import_passline_tickets('00000000-0000-4000-8000-00000000d001'), 'Passline helper allows caller permission check');
select ok(not public.has_academia_admin_permission('00000000-0000-4000-8000-00000000d002'), 'Academia helper rejects another users permission check');
select ok(public.has_academia_admin_permission('00000000-0000-4000-8000-00000000d001'), 'Academia helper allows caller permission check');
select ok(not public.has_media_posts_permission('00000000-0000-4000-8000-00000000d002'), 'Media helper rejects another users permission check');
select ok(public.has_media_posts_permission('00000000-0000-4000-8000-00000000d001'), 'Media helper allows caller permission check');
select ok(public.has_ticket_permission('tickets.view', '00000000-0000-4000-8000-00000000d001'), 'ticket helper allows the caller’s own permission');
select ok(not public.has_ticket_permission('tickets.edit', '00000000-0000-4000-8000-00000000d002'), 'ticket helper denies another user’s permission details');
select ok(public.has_scrum_event_permission('scrum.view', '00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-00000000d001'), 'scrum helper allows the caller’s event permission');
select ok(not public.has_scrum_event_permission('scrum.view', '00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-00000000d002'), 'scrum helper denies another user’s event permission details');
select ok(public.predictor_prediction_exists('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-00000000d001'), 'predictor helper reports the caller’s own prediction');
select ok(not public.predictor_prediction_exists('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-00000000d002'), 'predictor helper hides another user’s prediction');
reset role;

select * from finish();
rollback;
