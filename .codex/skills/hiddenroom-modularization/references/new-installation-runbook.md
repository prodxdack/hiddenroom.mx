# New Business Installation Runbook

## Current limit

This is the intended repeatable flow, not a claim that a fresh project is ready today. A clean Supabase migration replay currently stops because the first checked-in migration references `public.users`, which the repository does not create. The release planner is also plan-only; there is no automated installer or mass deploy yet.

Use one Supabase project per business until shared-project tenant isolation is enforced across database rows, RLS, Storage, functions, and Cloud jobs. Keep the same source code and release; store business settings and secrets in the business project.

## Flow for a new Store

1. **Capture the business brief.** Record business name, products, brand assets, accent color, support link, custom domain, payment providers, and whether the business needs Tickets, Events/ERP, Cloud, or only Store.
2. **Select existing modules.** Keep Store as the first release slice. List any additional modules and their dependencies before implementation. Avoid a custom fork for copy or theme changes.
3. **Provision a disposable project.** Use the reviewed fresh-install baseline and forward migrations. This step is blocked until the baseline is captured and verified; do not hand-create missing tables or replay old migrations over a current-schema snapshot.
4. **Install and configure.** Deploy the reviewed app/functions bundle to the project, then fill in Store's admin UI: name, catalog heading and copy, logo URL, accent color, and support URL. Configure generic Store Stripe credentials in `Store > Admin > Pagos`; the panel saves them through the admin-only Vault RPC and never reads secrets back. Its status reports Vault entries only, not Edge Function environment variables. The Mercado Pago configuration panel remains under Beat Store, and the generic Store checkout currently exposes Stripe only. Never place provider secrets in browser config or the release artifact.
5. **Configure the site boundary.** Set the domain, canonical URLs, social metadata, and site navigation through deployment-level configuration. The Store brand logo now supplies the favicon; the remaining site metadata and navigation are still coupled to Hidden Room.
6. **Verify with synthetic data.** Check the new business brand on all generic Store routes; admin-only settings updates; provider secret status without exposing values; catalog, cart, checkout, order, and fulfillment behavior; domain metadata; and that no other business's data is visible. Use provider test mode and no real payments.
7. **Register the installation.** Record project reference, deployment URL, app release, migration version, enabled modules, and secret references/status in the operator inventory. Do not record credential values.
8. **Roll out updates.** Build one immutable release, verify its SHA-256, run the plan-only compatibility check, deploy internal first, then one canary and small cohorts. Current tooling stops at planning; deployment outcomes, health gates, pause, and rollback still need an approved deployment mechanism.

## Prompt for the installation slice

Use a focused implementation prompt like:

> Prepare a Store installation for **[business]** using the existing Store module. First list which existing files and settings cover the request, what still depends on Hidden Room, required server-side secrets by name, and the local checks. Implement only the smallest configuration change needed, preserve payment/fulfillment and authorization behavior, add a targeted check, and do not deploy or mutate production.

## What the operator can configure today

| Setting | Current place | Boundary |
|---|---|---|
| Business name, catalog heading/copy, logo URL (also used as favicon), accent color, support URL | Store admin brand settings | Public display values in the business project's Supabase database |
| Stripe credentials for generic Store | `Store > Admin > Pagos` | Admin-only Vault RPC; only configured/not-configured status returns to the browser |
| Mercado Pago credentials | Beat Store admin | Server-side Vault RPC; not part of the generic Store checkout setup |
| Custom domain, canonical URLs, social metadata, shared navigation | Deployment/static site | Not yet a complete Store setup screen |
| Module selection and installation/release inventory | Operator process | Release planner validates synthetic or reviewed JSON only; it does not install |

## Exit gate

Call a Store installation repeatable only after a clean local reset from the reviewed baseline succeeds, a disposable project can be configured without code edits for business values, the Store security and checkout checks pass, and the project is registered with its exact app/migration release. A themed preview alone does not pass this gate.
