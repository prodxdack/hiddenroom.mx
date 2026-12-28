begin;

select plan(3);

insert into public.events (id, event_key) values
  ('11111111-1111-4111-8111-111111111111', 'EVENT_A'),
  ('22222222-2222-4222-8222-222222222222', 'EVENT_B');

select lives_ok(
  $$insert into public.hr_transactions (event_id, event_key, user_id)
    values ('11111111-1111-4111-8111-111111111111', 'EVENT_A', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$,
  'matching event ID and key are accepted'
);

select throws_ok(
  $$insert into public.hr_transactions (event_id, event_key, user_id)
    values ('11111111-1111-4111-8111-111111111111', 'EVENT_B', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$,
  '23514',
  'Event ID and event key must refer to the same event.',
  'mismatched event ID and key are rejected on insert'
);

select throws_ok(
  $$update public.hr_transactions
    set event_key = 'EVENT_B'
    where event_id = '11111111-1111-4111-8111-111111111111'$$,
  '23514',
  'Event ID and event key must refer to the same event.',
  'mismatched event ID and key are rejected on update'
);

select * from finish();
rollback;
