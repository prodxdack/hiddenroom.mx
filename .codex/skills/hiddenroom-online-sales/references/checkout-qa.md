# Online sales QA checklist

Use synthetic customer data. Never paste access tokens, full card numbers, or provider secrets into logs or reports.

## 1. Catalog and inventory

For every public event/product:

| Case | Expected evidence |
|---|---|
| No promo/code | Standard purchasable items appear; hidden promo inventory does not leak unless global. |
| Valid scoped code | Status changes to `Buscando tickets…`, then success; only the matching variant appears or is highlighted. |
| Invalid code | No secret inventory appears; customer receives a clear unavailable message. |
| Global promo | It remains distinguishable from scoped promos even when units or operational type match. |
| Empty/expired inventory | Selector, summary, and CTA become disabled with an intentional empty state. |
| Rapid typing | No stale response clears a newer result; no `Fetch is aborted` or blank custom picker. |
| Parallel load | Auth/session failure does not prevent public inventory. |

Run repeated requests against the inventory endpoint and record status, latency, and whether the expected variant is present. A single successful request is not enough to prove resilience.

## 2. Checkout session

Test one regular item and one promo item. Confirm:

- server response is a provider checkout URL and order reference;
- order stores the authoritative public name, variant, promo code, units, subtotal, fee, and total;
- provider line items equal the order breakdown;
- inventory is reserved for the requested physical quantity;
- duplicate submission does not create duplicate reservations or sessions.

Run negative requests for COVER, TEST without Admin, invalid event, invalid variant, quantity above the limit, missing name/email/phone, invalid promo price, and mismatched public name/price. Assert the status code and that no order or reservation is created on validation failure.

## 3. Payment and fulfillment

Use provider test mode and test payment methods when available. If production credentials are active, stop at session creation unless the user explicitly authorizes a real charge.

For a successful test payment, verify:

- webhook signature validation;
- one paid order despite duplicate webhook delivery;
- tickets/access records created exactly once and attached to the intended buyer;
- promo code recorded on the sale;
- confirmation email/account path uses the checkout email;
- admin sale and failure notifications do not duplicate.

For cancelled, expired, rejected, and provider-error sessions, verify the order state and that all reserved inventory is released.

## 4. Post-deploy evidence

After deployment:

1. Fetch the public HTML and confirm it references the new JS/CSS cache version.
2. Fetch the live JS bundle and confirm the relevant fix is present.
3. Smoke-test the public inventory endpoint with no code, a valid code, and an invalid code.
4. Check recent orders without exposing customer PII.
5. Confirm test orders are cancelled and `still_reserved = 0` before completing the work.

