---
name: hiddenroom-online-sales
description: Design, implement, audit, and deploy Hidden Room online sales flows across Tickets, Store, carts, Stripe or Mercado Pago, inventory, commissions, checkout sessions, webhooks, email delivery, and post-purchase fulfillment. Use when a change can affect what a customer buys or how a paid order is fulfilled.
---

# Hidden Room Online Sales

Use this skill for any customer-facing purchase flow. Keep product-specific rules intact while sharing reliable checkout behavior.

## Boundaries

- Treat the server/database and payment webhook as authoritative. Never trust client-supplied price, promo, inventory, role, payment status, or fulfillment state.
- Preserve provider distinctions. Do not replace or enable a payment provider without explicit authorization. Keep provider secrets and service-role credentials server-side.
- Do not charge a real card during QA by default. Creating a checkout session is a safe integration test; completing a payment requires a test-mode provider or explicit authorization for a real transaction.
- A test order must be cancelled or expired and its reservation verified as released before handing off.

- Current Store provider settings are project-wide: migrations use fixed Vault secret names and the setter/runtime RPCs have no business or tenant identifier. The provider forms are in Beat Store admin, while `store/admin.html` manages products. Do not describe these settings as per-client or share a project's credentials across businesses. Preserve this boundary until an approved tenant model or separate-project deployment is verified.
- `transfer-ticket` recipient search is an admin-only operation because it returns profile identifiers and contact details. Customer transfers must use a valid bearer session and confirm every selected ticket belongs to that user. Never make the recipient-search action generally available to authenticated users.

## Required architecture

1. Load catalog/inventory independently from optional authentication. Authentication or profile loading must never block public inventory.
2. Use a stable product/variant identity through the whole flow: product or ticket name/id, price, units, promo scope, and provider metadata. Do not identify a variant only by a broad type such as `ESTÁNDAR`.
3. Validate the selected variant again on the server using the authoritative inventory. For promotions, match the normalized code, public name/variant, units, and effective price; support both scoped and global promotions without mixing price groups.
4. Calculate subtotal, service fee, and total on the server. Use one rounding policy and send the same amounts as provider line items and order records.
5. Reserve inventory atomically with an expiry. Make reservation and payment handling idempotent. Release reservations on cancelled, rejected, expired, or provider-error orders.
6. Fulfill only after a verified, idempotent paid webhook. A pending checkout session is not a sale.

## Frontend reliability rules

- Never abort an inventory request merely because a customer is typing a promo code. Debounce input, tag requests with a monotonically increasing id, ignore stale responses, and let the latest request finish.
- Keep the current valid catalog visible while a new promo lookup is pending. Show an explicit `Buscando tickets…` state and a clear invalid/unavailable state.
- After async inventory arrives, update the native control, custom picker, selected value, quantity limits, summary, and purchase button together. Do not leave a custom selector empty when the API returned options.
- Retry one transient inventory failure automatically, then show a useful error/toast with a diagnostic reference. Never expose raw abort messages or secrets.
- Add a cache-busting version whenever a route loads changed JS/CSS. Verify the live HTML references the new bundle after deployment.
- Preserve mobile behavior: no horizontal overflow, no input zoom, safe-area spacing, persistent player clearance, and a purchase button that remains reachable.

## Product rules to preserve

- Never sell COVER tickets online.
- TEST tickets are visible/purchasable only for an authorized Admin path.
- Guest checkout may collect an email, but fulfillment and post-purchase access must use the same normalized email/account linkage.
- The customer-facing name is the public product/ticket name; operational types are for permissions and fulfillment only.
- Service fees must be visible in the breakdown and match the final provider total.

## QA and release gate

Before production, run the checklist in [references/checkout-qa.md](references/checkout-qa.md). At minimum verify:

- no-code catalog, each valid promo, invalid promo, zero availability, and loading/error states;
- concurrent inventory requests and stale-response behavior;
- quantity limits, price/fee math, duplicate-submit prevention, and mobile form interaction;
- valid checkout-session creation, provider redirect/cancel return, webhook fulfillment, duplicate webhook idempotency, and reservation release;
- negative paths for COVER, TEST, invalid event, invalid variant, invalid quantity, missing customer data, and unauthorized role;
- live bundle/cache version, Edge Function version, database migration status, and post-deploy smoke checks.

Record any provider credential, physical-device, or real-payment step that could not be tested instead of treating an untested path as passing.

## References

- Read [references/checkout-qa.md](references/checkout-qa.md) for the repeatable matrix and evidence requirements.
- Read `hiddenroom-supabase` and `hiddenroom-security` when the change touches migrations, Edge Functions, RLS, roles, webhooks, or secrets.
- Read `hiddenroom-testing` for the broader route and responsive regression suite.

