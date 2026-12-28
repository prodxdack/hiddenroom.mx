# ERP Model

## Tables and Concepts

- `events`: event catalog with `event_key`, name, date, status.
- `hr_transactions`: finance rows linked to events and event keys. When both identifiers are present, a database trigger requires them to identify the same event; do not rely on an `event_id`/`event_key` OR match to represent a valid cross-event link.
- `event_user_permissions`: per-event booleans such as `can_view`, `can_add_finance`, `can_edit_finance`, `can_view_scrum`, `can_edit_scrum`.
- `event_counterparties`: people/entities participating in events.
- `event_participations`: percentages and roles for counterparties.
- `tasks`: scrum/operations tasks guarded by role or permission key.
- `sessions`, `contracts`, `downloads`, `scores`, `notifications`: client and member operational data.
- Store/media/tickets may surface in dashboard but keep their own module rules.

## Option Strings

Dashboard constants include:

- Transaction types: `INGRESO`, `EGRESO`.
- Payment status: `sin apartado`, `apartado`, `saldado`.
- Session/service concepts include membership, recording, basic/premium sessions, distribution, custom.

Treat option strings as data contracts; changing them requires migration and compatibility UI.

## RLS Pattern

Existing UI and policies may reference `is_admin()`, `get_my_role()`, or `users.roles`, but those helpers are not a secure boundary while their source columns are client-mutable. Preserve them for compatibility until an approved migration introduces a protected source. Event collaborators use scoped `event_user_permissions`; client records must be restricted to the public `users.user_id` mapped from `auth.uid()`. Review table/column grants and negative cross-user access alongside RLS.
