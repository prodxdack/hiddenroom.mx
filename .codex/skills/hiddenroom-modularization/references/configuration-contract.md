# Module Configuration Contract

Status: proposed contract for implementation. These fields are not asserted to exist in the current database or admin UI.

## 1. Module manifest

Each reusable capability should declare:

- `id` and `version`;
- routes and entry points;
- dependencies on other modules;
- required public settings;
- secret names/references required on the server;
- tables, storage, Edge Functions, APIs, or external services used;
- permissions and ownership rules;
- an activation check and local verification steps.

Use manifests to explain and assemble existing capabilities. Do not add a registry runtime or generic plugin engine unless a real use case requires it.

## 2. Business setup

The admin setup flow should collect values from these separate groups:

| Group | Examples | Exposure |
|---|---|---|
| Business identity | display name, logo, domain, support details | Public after activation |
| Theme | semantic color tokens, font choice, optional layout variant | Public |
| Module selection | enabled modules and their dependencies | Admin only |
| Module settings | currency, fulfillment mode, event behavior, public API identifiers | Public or admin-only according to use |
| Provider credentials | payment secret, webhook secret, private API keys | Write-only input; store in server-side secret storage |
| Authorization | owners, collaborators, module permissions, data ownership | Private; enforced by backend/database |

Show credential status such as configured/missing. Never read a saved secret back into the browser.

## 3. Activation sequence

1. Select a module and show dependencies and required setup.
2. Save business identity and theme values.
3. Validate module-specific public settings.
4. Save credentials through an authorized server-side boundary.
5. Run a provider/API connection check that does not perform a real payment or destructive action.
6. Preview the public route and settings.
7. Enable the module only when required settings and access checks pass.

## 4. Store pilot acceptance

The Store pilot now lets an admin change the public business name, logo HTTPS URL, catalog title and description, accent color, and support URL in the existing Store admin page without touching checkout. Stripe and Mercado Pago credentials already have separate Beat Store admin forms backed by Vault RPCs; keep those secrets server-side. Domain, favicon, social metadata, global navigation, and module activation remain installation-level work. Checkout must continue to validate price, inventory, fees, payment status, fulfillment, and authorization using the existing trusted boundaries.

## 5. Deployment model gate

For the first customer-facing version, use **one Supabase project per business with one shared codebase deployed to each project**. Keep business settings and provider secrets inside that business's project. This matches the current fixed project-wide Vault keys and avoids a repository-wide tenant migration.

The tradeoff is operational: each project needs setup, backups, and module upgrades. Automate provisioning and upgrades after the Store setup flow works; do not fork the module source for each customer.

A shared project is a later option only if customer demand makes it necessary. In that model every business-owned row, order, storage object, job, secret reference, and function must be tenant-scoped and tested against cross-tenant access.

Current Vault RPCs use fixed project-wide provider secret names and accept no business identifier. Current Cloud uses one server root with user folders. Neither supports the shared-project model by itself. Do not add a partial tenant ID column and call the platform isolated.

## 6. Authorization gate

Before adding any settings write, verify table grants, column privileges, RLS, and the source used to authorize administrators against Supabase Local. The existing provider-setting RPCs call `is_admin()`; repository security guidance treats role helpers as a compatibility path until the role source is proven protected. Do not add another privileged write by copying the UI's admin check. Test both authorized and denied callers, including one user attempting to change another business's settings.

## Future Debian path

Keep a stable module-facing API and move one server-side capability at a time only after Debian operations meet agreed readiness criteria. The current Cloud agent already runs as a Debian filesystem worker, and beat-audio analysis is documented as a private Debian service behind an Edge Function; these are narrow server-side boundaries, not proof that the whole app is ready to self-host.

Before moving a service, verify:

- a documented API contract and a caller-authentication method that does not trust browser-supplied roles;
- idempotent job handling and clear ownership of retries, timeouts, and durable state;
- secret injection outside Git and browser bundles;
- TLS/ingress, firewall and filesystem boundaries, supported OS/runtime updates;
- service supervision, health checks, useful logs/alerts, capacity evidence, and a tested deploy/rollback path;
- verified backups and a restore rehearsal for any state the service owns;
- explicit availability and recovery targets agreed for that service.

Keep Supabase Auth, database, RLS, and Storage in place initially unless their own migration is separately designed and tested. Do not move several coupled services in one cut or call the Debian host production-ready from a successful health check alone.

## Store pilot in three short cuts

1. **Secure settings boundary:** inspect current local grants/RLS and the protected admin source. Add a project-local brand settings record and public read/admin write boundary only after authorized and denied pgTAP cases pass. If the admin source is not protected, stop at that prerequisite.
2. **Existing admin UI:** add the smallest identity/theme form to the current Store administration, keep the Hidden Room defaults as fallback, and apply settings only to selected Store routes. Leave provider secrets in server-side configuration.
3. **Second-brand QA:** use synthetic settings to verify save/load, public rendering, denied admin writes, no secret leakage, and unchanged price, stock, fee, checkout and fulfillment behavior. No real payments.

## 8. Keep the first version small

Implement only the fields required by the first Store deployment. Prefer one setup screen that calls existing safe server functions over a new configuration framework. Do not bundle module marketplace, billing, role management redesign, deployment automation, or provider migration into the Store pilot.


## Fresh-Install Blocker

A clean Supabase Local reset stops at the first checked-in migration, `20260606161000_email_is_registered.sql`, because it references `public.users` and no earlier migration creates that table. The Store brand CI uses a synthetic prerequisite fixture and proves only the Store settings migration/RLS. Do not claim full-project provisioning from a clean install yet. See [fresh-install-recovery.md](fresh-install-recovery.md) for evidence and the safe baseline/migration-history recovery sequence.
