# Hidden Room Module Catalog

This is a navigation index, not proof that modules are independently deployable or multi-tenant. Verify the current implementation before changing it.

| Capability | Known entry points | Backend or provider boundary | Reuse note |
|---|---|---|---|
| Public site and shared chrome | `index.html`, `site.js`, `styles.css` | Static site; browser Supabase client is user-scoped/public | Brand, routes, and visual tokens are coupled to the current site. |
| Portal and dashboard | `portal/`, `portal/dashboard.js` | Supabase Auth, RLS, RPCs, and dashboard sections | One SPA contains several business areas; section visibility is not authorization. |
| Store and Beat Store | `store/` | Supabase tables/RPCs and payment-specific Edge Functions; Beat Store uses Mercado Pago, other products may use Stripe | Keep catalog/price authority, provider behavior, producer rules, and fulfillment intact. |
| Tickets | `tickets/` | Supabase ticket/order data and checkout/webhook functions | Ticket kind, event scope, inventory, checkout, and delivery have distinct rules. |
| Events and ERP | `portal/dashboard.js`, `events`, `hr_transactions`, and `event_user_permissions` | Finance and operations are scoped by per-event permissions; these are event permissions, not a documented business-tenant boundary. | Confirm business ownership and event scoping before extracting shared components. |
| Media | `media/` | Supabase CMS data and storage | Public display and admin editing have different access boundaries. |
| Cloud | Portal cloud manager, `cloud/`, `cloud_jobs`, `cloud-staging`, `cloud-* ` Edge Functions, and Debian agent | Staging is keyed by authenticated user; the Debian agent writes under one `CLOUD_HIDDENROOM_ROOT` with a user-folder convention. | Browser must not get filesystem access or service-role credentials. The current root is project/server configuration, not a business-tenant boundary. |
| Kairen AI | `kairen/` | `supabase/functions/kairen-gemini` | Keep model credentials and privileged calls server-side. |
| APIs and Edge Functions | 22 Edge Functions plus `_shared` under `supabase/functions/`; domains include Store/payments, Tickets, Cloud, Admin, Kairen, Instagram analysis, and beat analysis | Function URLs and callers are feature-specific; some share checkout/webhook or staging/job records | Build a compact caller, auth, config/secret, and data-contract index before extracting common API adapters. |

## Current readiness snapshot

| Capability | Verified status | Smallest next slice |
|---|---|---|
| Store | `store/admin.html` is a product CRUD screen. Payment setup is surfaced in Beat Store admin; Stripe and Mercado Pago credentials use fixed project-wide Vault names through admin RPCs. This is not per-business provider configuration. | Choose whether client installs get separate Supabase projects or share a tenant-aware project; then prototype public brand settings in one Store page. |
| Tickets | Checkout has provider-specific functions and uses Store order/inventory records. | Inventory event-scoped assumptions and list its required settings before extracting configuration. |
| Events/ERP | Several ERP and event finance views live in the Portal dashboard SPA and use event permission data. | Identify one event view and its data boundary; avoid moving the dashboard wholesale. |
| Cloud | Frontend, Supabase staging/jobs/Edge Functions, and a Debian filesystem agent form a documented boundary. | Audit per-customer storage root and authorization before promising reusable hosting. |
| Media and Kairen | Each has a frontend area and Supabase-backed server/data boundary. | Record exact API, settings, and permission requirements from implementation when selected for reuse. |
| APIs and Edge Functions | Functions are organized by operation under `supabase/functions/`; callers and contracts vary. | Build a caller-to-function index before creating a generic API layer. |

This snapshot reflects repository source and documentation reviewed for the first audit. It is an initial inventory, not an exhaustive security review or a claim that any module is deployable for another business.


## Current readiness snapshot

| Capability | Verified status | Smallest next slice |
|---|---|---|
| Store | `store/admin.html` manages product records. Payment setup appears in Beat Store admin; provider credentials use fixed project-wide Vault names and RPCs with no business identifier. Store titles, copy, support links, and some colors are also embedded in HTML/CSS. The setup RPCs authorize through `is_admin()`; the repo's security guidance says to verify protected role sources and grants before using that pattern for new mutations. | Confirm separate-project versus shared-tenant deployment. Then prototype scoped public brand settings for one Store route; keep payment credentials server-side. |
| Tickets | Checkout uses provider-specific functions and shared Store order/reservation records. Ticket validation is assigned per event through `event_user_permissions.can_validate_tickets`. Provider Vault entries are project-wide. | Map event/business ownership and settings; keep checkout shared and add no tenant assumptions in the UI alone. |
| Events/ERP | Event finance and operation views live in the Portal dashboard SPA; access is represented by per-event permission flags. | Map whether one business can own multiple events and where that ownership is enforced before adding business-level setup. |
| Cloud | Upload staging is under authenticated user paths; one server `CLOUD_HIDDENROOM_ROOT` contains the user-folder layout. The service-role agent is a separate server boundary. | Decide per-project versus shared tenant deployment, then verify the filesystem mapping and agent auth. Do not treat user folders as tenant isolation. |
| Media and Kairen | Each has a frontend area and Supabase-backed server/data boundary. | Record exact API, settings, and permission requirements from implementation when selected. |
| APIs and Edge Functions | Functions are organized by operation under `supabase/functions/`; callers and contracts vary. | Build a caller-to-function index before adding a generic API layer. |

The Store already has a token-based styling foundation, but that is not a customer theme editor. The public Store page contains Hidden Room-specific page metadata and copy; module CSS also includes literal brand colors. Do not claim a new business can be set up by changing theme values alone.

This snapshot reflects the first source review, not an exhaustive security review or a claim that a module is deployable for another business.

## Configuration boundary to verify

Before promising a deployable module for another business, inspect where its values live:

- safe public settings: display name, public copy, logo/theme assets, and enabled presentation options;
- private settings: payment/provider credentials and service-role secrets, held in Vault or server environment;
- business data and access: tables, ownership, RLS, functions, storage paths, and jobs.

The repository documents provider configuration for parts of Store, but this catalog does not establish a general tenant configuration model. Do not add tenant-wide configuration or market the system as multi-tenant until enforcement has been audited end to end.


## Edge Function First-Pass Index

The repo currently lists 22 function directories (plus `_shared`). This grouping comes from names and route layout; inspect each function before treating it as a complete API contract.

- **Store/payments:** `create-checkout-session`, `create-order`, `mercadopago-webhook`, `stripe-webhook`.
- **Tickets:** `claim-ticket-orders`, `create-ticket-order`, `create-ticket-stripe-session`, `request-ticket-access`, `ticket-inventory`, `transfer-ticket`; ticket fulfillment also uses `stripe-webhook`.
- **Cloud:** `cloud-list`, `cloud-upload`, `cloud-folder`, `cloud-delete`.
- **Admin:** `admin-auth-audit`, `admin-create-user`, `admin-delete-user`.
- **Other domain services:** `analyze-beat-audio`, `ig-analyze-comments`, `ig-list-media`, `kairen-gemini`, `server-status`.

Next small audit: record for each route its frontend/server caller, caller auth, secrets required (names only), tables/RPCs touched, and local check. Do not consolidate functions only because their names look similar.
