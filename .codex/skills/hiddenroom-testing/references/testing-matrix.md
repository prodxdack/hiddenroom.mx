# Testing Matrix

## Frontend Syntax

Run `node --check` for every changed `.js` file. The Store CI also runs `node --test store/brand-config.test.mjs` to verify dynamic title markers on the six generic Store routes and shared-runtime wiring for orders; this is a static contract check, not browser QA. Edge Function TypeScript may need Supabase/Deno tooling; at minimum inspect syntax and imports.

## Responsive Visual QA

Check about:

- 390px mobile.
- 768px tablet.
- 1440px desktop.

Look for overflow, overlapping nav, broken drawers, clipped buttons, unreadable tables, and ticket print regressions.

## Auth Roles

- Guest: home, media public, store catalog/cart, login/register.
- Authenticated client: dashboard client views, store orders, scores/downloads scoped to self.
- Collaborator/partner: allowed ERP or scrum views only.
- Admin: media CMS, store admin, tickets admin, dashboard admin tables, cloud file manager.

## Automated Supabase Authorization

- Start Supabase Local and seed synthetic identities for `anon`, client A, client B, collaborator, and admin.
- Assert table privileges and sensitive column privileges separately from RLS.
- For each scoped table, test the permitted owner case and client A attempting client B's `SELECT`, `INSERT`, `UPDATE`, and `DELETE` paths as applicable.
- Test exposed views as the calling role and require `security_invoker` or no client grant.
- Test RPC grants, confirm privileged functions are not executable by `PUBLIC`, and exercise internal authorization for any `SECURITY DEFINER` function. Permission or status helpers that accept caller-supplied user/event IDs must reject anonymous execution unless the public flow requires it, preserve signed-in grants required by RLS, and deny a non-admin caller when the supplied user ID is someone else.
- Invoke Edge Functions locally for unauthenticated, unauthorized, cross-user, and authorized cases, especially before service-role access. For `transfer-ticket`, verify recipient lookup returns 403 for a signed-in non-admin, while the admin path can search; verify customer transfer rejects tickets not owned by the caller. CI checks `Cache-Control: no-store` on Admin user create/delete/audit, ticket transfer, Store and Ticket checkout responses, ticket-order claims, and live server-status responses; source-contract checks for `server-status` verify the HTTPS Cloud proxy and no hard-coded metrics. These checks do not exercise live Edge authorization or Cloud connectivity.
- Keep fixtures synthetic and deterministic; do not point automated tests at project `rpcunbkstadgngqrjafp`.

## Multi-Installation Releases

Run `node --test tools/module-releases/verify-artifact.test.mjs` to confirm local artifact bytes match release SHA-256 metadata, then run `node --test tools/module-releases/validate-plan.test.mjs` and validate a release/inventory/rollout JSON plan with `node tools/module-releases/validate-plan.mjs release.json inventory.json rollout.json`. This proves metadata, target compatibility, duplicate checks, internal/canary/cohort order, and paused state only; it does not deploy or verify live targets. For an actual release across customer implementations, verify the exact artifact/version and target inventory, run one internal/canary deployment first, track per-install migration and health status, and stop the rollout on a failed gate. Confirm customer settings and secret references survive deployment. Exercise rollback on a non-production installation before mass rollout; production rollout still follows AGENTS.md approval and backup rules.

## Module Flows

- Store: catalog filter/search, product detail, cart quantity, checkout function, success page, orders page.
- Store rebrand pilot: fresh local settings for a second brand, public name/logo/copy/theme render on all selected Store routes, saved provider credentials are status-only in the browser, unauthorized settings writes are denied, checkout prices/inventory/fees/fulfillment remain unchanged, and no real payment is made.
- Media: public list, post detail, admin auth gate, create/edit draft, cover upload.
- Tickets: event list, generation, folio ranges, QR validation, print/download.
- Portal: login/register/recovery, section navigation, notifications, profile, membership and ERP tables.
- Portal modal sequence: onboarding (if required) → Instagram → WhatsApp/celular → legal consent or invitation; test cancellation, logout, SPA teardown, and a second pending invitation without overlap.
- Memberships: no `anon` access to `membership_dashboard`, self-only client access, global admin access, cross-client denial, historical-data preservation, and parity between Cliente > Membresías and ERP > BB.DD. > Membresía.
- Payments: provider-specific checkout/webhook tests; Beat Store uses Mercado Pago, while other products may use Stripe. Preserve order and fulfillment behavior.
- Downloads and exclusive licenses: owner-only access, denied cross-client access, release/entitlement rules, exclusive-license uniqueness, and admin management paths.
- Cloud: list, upload via staging, create folder, delete file/folder, pending job handling, and remote service health when approved. Node CI tests the shared path normalizer, rejects `.`/`..` segments, and checks that all four filesystem handlers apply the guard before creating jobs. It checks that list/upload/folder use the same Academia path matcher, and that each handler resolves the authenticated caller and enforces its admin/Academia gate before creating a service-role job. These are source-contract checks; they do not invoke the Edge Functions or prove runtime authorization. Locally invoke every Edge route with missing, invalid, non-admin, and authorized sessions; assert cross-user staging paths are rejected and the Debian agent rejects paths or child names escaping its configured root and existing symlink components.
- Debian Cloud routing: if testing production, use `hiddenroom-debian-server` to verify `cloudflared`, Docker `filebrowser`, `mysauth-cloud-agent`, ports, and route probes without exposing secrets. Keep one worker process: pending-job selection and transition to `processing` are separate requests, so multiple workers can race. Add an atomic claim/lease and a concurrency test before enabling more than one worker.
- MysAuth Cloud app: `node --check cloud/server.js`, `node --check cloud/public/cloud.js`, `/health` returns 200, `/api/files` returns 401 without token, File Browser fallback returns 200 on `127.0.0.1:8081`.
- Kairen: UI loads and Edge Function error states are handled.

## Remote Dependencies

Provider sandboxes and authenticated integrations may require credentials. Keep secrets out of output and state clearly what was not exercised; never replace local authorization tests with production writes.



## Fresh Database Bootstrap

A module-specific CI fixture may isolate the module migration and supply only its verified prerequisites. Report its scope clearly. Do not treat that test as proof that the full repository can initialize a new Supabase project. Require a clean `supabase db reset --local` from checked-in migrations before calling new-business provisioning reproducible.
