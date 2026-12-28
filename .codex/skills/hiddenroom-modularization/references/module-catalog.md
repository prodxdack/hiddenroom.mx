# Hidden Room Module Catalog

This is a navigation index, not proof that modules are independently deployable or multi-tenant. Verify the current implementation before changing it.

| Capability | Known entry points | Backend or provider boundary | Reuse note |
|---|---|---|---|
| Public site and shared chrome | `index.html`, `site.js`, `styles.css` | Static site; browser Supabase client is user-scoped/public | Brand, routes, and visual tokens are coupled to the current site. |
| Portal and dashboard | `portal/`, `portal/dashboard.js` | Supabase Auth, RLS, RPCs, and dashboard sections | One SPA contains several business areas; section visibility is not authorization. |
| Store and Beat Store | `store/` | Supabase tables/RPCs and payment-specific Edge Functions; Beat Store uses Mercado Pago, other products may use Stripe | Keep catalog/price authority, provider behavior, producer rules, and fulfillment intact. |
| Tickets | `tickets/` | Supabase ticket/order data and checkout/webhook functions | `transfer-ticket` customer transfers verify ticket ownership; recipient search returns profile contact fields and is admin-gated in this branch. Edge Function authorization tests are not yet part of CI. Admin user create/delete/audit and ticket transfer responses set `Cache-Control: no-store`; CI checks this cache-header contract, not full function authorization. Direct `event_tickets` reads allow an owner to read their own tickets or a user with global `tickets.view`; edits use global `tickets.edit`. Ticket validation RPCs separately enforce `event_user_permissions.can_validate_tickets` against the ticket's event. `delete_ticket_batch` has an internal admin guard and is only called by the authenticated ticket-admin UI; a new branch migration also revokes any direct `anon` execute grant while retaining authenticated execution, with CI grant assertions. The production warning remains until an authorized deployment applies that migration. Do not treat the validator grant as tenant isolation or as the table's general read grant. |
| Events and ERP | `portal/dashboard.js`, `events`, `hr_transactions`, and `event_user_permissions` | Finance and operations are scoped by per-event permissions; these are event permissions, not a documented business-tenant boundary. A database trigger rejects finance rows whose non-null event ID and event key point to different events, preventing a row from crossing two event permission scopes. | Confirm business ownership and event scoping before extracting shared components. |
| Media | `media/` | Supabase CMS data and storage | Public display and admin editing have different access boundaries. |
| Cloud | Portal cloud manager, `cloud/`, `cloud_jobs`, `cloud-staging`, `cloud-*` Edge Functions, and Debian agent | Staging is keyed by authenticated user; Cloud Edge Functions verify Supabase sessions and admin/Academia permissions before enqueuing `cloud_jobs`. All four Cloud file operations reject `.` and `..` path segments before enqueuing a job. The Debian agent applies root containment, safe child-name checks, and rejects existing symlink components under one `CLOUD_HIDDENROOM_ROOT`. Cloud file-list, folder, upload, and delete API responses disable HTTP caching because their contents and status are user-sensitive. It polls `pending` jobs and marks them `processing` in separate requests, with no atomic claim; keep one worker until a claim/lease operation is implemented and tested. | Browser must not get filesystem access or service-role credentials. The current root is project/server configuration, not a business-tenant boundary. Node CI checks that each handler authenticates, resolves the caller profile, and enforces admin/Academia access before creating a privileged job; these are source-contract checks, not runtime Edge authorization tests. |
| Kairen AI | `kairen/` | `supabase/functions/kairen-gemini` | Keep model credentials and privileged calls server-side. |
| APIs and Edge Functions | 22 Edge Functions plus `_shared` under `supabase/functions/`; domains include Store/payments, Tickets, Cloud, Admin, Kairen, Instagram analysis, and beat analysis | Function URLs and callers are feature-specific; some share checkout/webhook or staging/job records | Build a compact caller, auth, config/secret, and data-contract index before extracting common API adapters. |

## Current readiness snapshot

| Capability | Verified status | Smallest next slice |
|---|---|---|
| Store | Store now has `store_brand_settings` for project-scoped business name, catalog title/description, HTTPS logo URL, accent color, and HTTPS support URL; the existing admin page edits these fields. The shared Store runtime applies these values on catalog, product, cart, checkout, success, and orders routes (page title, brand-name markers, logo, accent, and support links where marked); this is presentation configuration, not tenant isolation. Beat Store keeps its specialized flow and is not covered by this generic Store branding. Generic Store admin now configures Stripe through the admin-only Vault RPC; Beat Store admin configures Stripe and Mercado Pago. The generic Store checkout UI currently exposes Stripe only, so do not promise Mercado Pago as a generic Store option. Supabase Local CI covers Store configuration, view caller-RLS, permission-helper scoping, and denied client execution on sensitive RPCs. Domain, canonical URLs, social metadata, and global navigation remain installation-level concerns; the configured logo now also supplies the favicon. A lightweight Node syntax check for shared Store modules is also wired into the same CI workflow. A read-only production privilege check found authenticated cannot update `public.users` or its `roles` column; `is_admin()` reads that protected role source. This does not prove a complete fresh install or shared-project tenant isolation. | Resolve the full-project fresh-install baseline, then expand the setup UI only for settings a second business actually needs. |
| Tickets | Checkout uses provider-specific functions and shared Store order/reservation records. Ticket validation RPCs enforce `event_user_permissions.can_validate_tickets` per event; direct table reads also allow owners to read their own tickets, while staff reads/edits use global `user_permissions` flags. Provider Vault entries are project-wide. | Decide whether a business's ticket staff should have global or event-only table access before packaging; keep checkout shared and add no tenant assumptions in the UI alone. |
| Events/ERP | Event finance and operation views live in the Portal dashboard SPA; access is represented by per-event permission flags. A trigger now enforces that a transaction's event ID and event key match when both are present; Supabase Local CI tests mismatched inserts and updates. | Map whether one business can own multiple events and where that ownership is enforced before adding business-level setup. |
| Cloud | Upload staging is under authenticated user paths; `cloud_jobs` has RLS enabled and no client policies, so Edge Functions mediate access. One server `CLOUD_HIDDENROOM_ROOT` contains the user-folder layout; Edge Functions check sessions and role/Academia permission before using the service-role job path, and the worker contains filesystem paths. Cloud Node CI checks the shared path normalizer, dot-segment guard, Academia matcher, and source ordering for session/profile/permission checks before privileged job creation; runtime Edge authorization cases are not exercised. The Debian worker's filesystem path tests pass, but its pending-job poll and processing update are not an atomic claim; multi-worker hosting needs a database-backed lease/claim contract. | Decide per-project versus shared tenant deployment, then verify the filesystem mapping and agent auth. Do not treat user folders as tenant isolation. |
| Media and Kairen | Each has a frontend area and Supabase-backed server/data boundary. | Record exact API, settings, and permission requirements from implementation when selected. |
| APIs and Edge Functions | Functions are organized by operation under `supabase/functions/`; callers and contracts vary. | Build a caller-to-function index before adding a generic API layer. |

The Store already has a token-based styling foundation, but that is not a customer theme editor. The public Store page contains Hidden Room-specific page metadata and copy; module CSS also includes literal brand colors. Do not claim a new business can be set up by changing theme values alone.

Security audit follow-up: production inspection found four public views using owner privileges while anon/authenticated had broad view grants. The branch hardens `hr_event_transactions_clean`, `membership_dashboard`, `predictor_leaderboard`, and `users_safe`; base tables already grant authenticated SELECT and enforce their own RLS. The synthetic pgTAP suite checks view options, grants, read-only behavior, self-row filtering, and both client roles denied on sensitive RPCs. The same migration revokes direct `anon` and `authenticated` execution from `sync_ig_contest_benefits_for_user`; its only database callers are trusted users/contest trigger wrappers. It also closes `email_is_registered`, which had no in-repo caller and exposed whether an email had an account. The production linter also reported callable SECURITY DEFINER lookups that accept caller-supplied identity inputs. The branch revokes anonymous access to `has_ticket_permission`, `has_scrum_event_permission`, `predictor_prediction_exists`, `can_edit_tickets`, `can_import_passline_tickets`, and `has_academia_admin_permission`; signed-in grants remain for policies that use them. A new migration also restricts `can_import_passline_tickets`, `has_academia_admin_permission`, and `has_media_posts_permission` to the caller's own ID or an admin/service role. Anonymous execution remains on `has_media_posts_permission` because a public Media read policy invokes it; the function returns false for anonymous callers and cannot inspect another user's permission. Synthetic pgTAP coverage checks grants plus own-user success and cross-user denial. Many other SECURITY DEFINER RPCs still need a caller-by-caller pass before changing grants; several have internal admin checks and trigger routines depend on privileged execution. This does not finish the full-project fresh-install baseline.

## Configuration boundary to verify

Before promising a deployable module for another business, inspect where its values live:

- safe public settings: display name, public copy, logo/theme assets, and enabled presentation options;
- private settings: payment/provider credentials and service-role secrets, held in Vault or server environment;
- business data and access: tables, ownership, RLS, functions, storage paths, and jobs.

The repository documents provider configuration for parts of Store, but this catalog does not establish a general tenant configuration model. Do not add tenant-wide configuration or market the system as multi-tenant until enforcement has been audited end to end.


## Mass Update Path

Each business installation should keep its own configuration, provider secrets, data, project reference, current app version, and migration version. Distribute the same immutable module release across installations through an operator-controlled staged rollout; do not copy local customer config into source or use a UI styling change as a reason to overwrite data.

A local artifact verifier compares built bytes to the release manifest SHA-256; a plan-only validator then checks release metadata, module/migration compatibility, target inventory, internal-before-customer-canary/cohort ordering, duplicate targets, and pause state. It runs in CI but does not deploy, check target health/backups, record rollout outcomes, or roll back. Read `references/update-distribution.md` for its input contract and the remaining deployment work.

## Debian Hosting Path

Cloud already uses a Debian filesystem worker, and beat-audio analysis is documented behind a private Debian service called by an Edge Function. Those are narrow boundaries. Supabase Auth, RLS, Storage, and the remaining Edge Functions are still separate dependencies and need independent migration plans.

## Edge Function First-Pass Index

Read [edge-function-map.md](edge-function-map.md) for the file-based first-pass inventory of callers, auth boundaries, data objects, RPCs, and secret names.

The repo currently lists 22 function directories (plus `_shared`). This grouping comes from names and route layout; inspect each function before treating it as a complete API contract.

- **Store/payments:** `create-checkout-session`, `create-order`, `mercadopago-webhook`, `stripe-webhook`.
- **Tickets:** `claim-ticket-orders`, `create-ticket-order`, `create-ticket-stripe-session`, `request-ticket-access`, `ticket-inventory`, `transfer-ticket`; ticket fulfillment also uses `stripe-webhook`.
- **Cloud:** `cloud-list`, `cloud-upload`, `cloud-folder`, `cloud-delete`.
- **Admin:** `admin-auth-audit`, `admin-create-user`, `admin-delete-user`.
- **Other domain services:** `analyze-beat-audio`, `ig-analyze-comments`, `ig-list-media`, `kairen-gemini`, `server-status`.

Next small audit: record for each route its frontend/server caller, caller auth, secrets required (names only), tables/RPCs touched, and local check. Do not consolidate functions only because their names look similar.


## Fresh-Install Readiness

Use [new-installation-runbook.md](new-installation-runbook.md) for the current new-business flow, Store setup boundary, and exit gate.

A clean local migration replay stops at `20260606161000_email_is_registered.sql`: it references `public.users`, but the repository has no earlier migration that creates the table. Store CI validates its own migration against a synthetic prerequisite and passed 12 pgTAP checks; this is not a full bootstrap test. A safe recovery sequence, including migration-history handling and staging gates, is in [fresh-install-recovery.md](fresh-install-recovery.md). Do not provision a business project from this repository until that baseline is reproducible.
