# Edge Function First-Pass Map

This is a static inventory from the current `supabase/functions/*/index.ts` files. It records object/function names and secret variable names only; it does not verify live project grants or secret values. Confirm each caller and auth path before changing a function.

| Area | Functions | Data and RPC boundary | Auth/config boundary |
|---|---|---|---|
| Admin | `admin-auth-audit`, `admin-create-user`, `admin-delete-user` | `users` and Supabase Auth admin APIs | Authenticated admin flow; service-role work is server-side. Verify the admin source and grants locally. |
| Store checkout | `create-checkout-session`, `create-order` | Products, orders, order items, exclusive inventory; reservation/release and payment ledger RPCs | Stripe/Mercado Pago runtime config plus provider fallback envs; server-side service role. |
| Ticket operations | `claim-ticket-orders`, `create-ticket-order`, `create-ticket-stripe-session`, `request-ticket-access`, `ticket-inventory`, `transfer-ticket` | Events, event tickets, orders, event-scoped reserve/transfer/permission RPCs | `transfer-ticket` requires a valid user session; customer transfers verify ownership, while recipient search and batch assignment require admin. Search returns profile PII, so keep it behind that admin check. `request-ticket-access` uses a generic response for purchase lookup. Checkout and claim responses set `Cache-Control: no-store` because they carry payment session URLs, order details, or account-specific claim results. Provider setup remains project-scoped. |
| Payment webhooks | `mercadopago-webhook`, `stripe-webhook` | Payment ledger and Store/Ticket fulfillment records | Provider signatures and server-side credentials; no browser user session should be assumed for webhook identity. |
| Cloud | `cloud-list`, `cloud-upload`, `cloud-folder`, `cloud-delete` | `cloud_jobs`, user/permission records, private staging, Debian worker | Authenticated caller plus server service role. Node CI checks session/profile/permission ordering before privileged job creation and path guards. The Debian agent rejects root escapes, unsafe child names, and existing symlink components under `CLOUD_HIDDENROOM_ROOT`. Its pending-job select and `processing` update are separate requests, so operate one worker until an atomic claim/lease is implemented and tested. |
| Beat analysis | `analyze-beat-audio` | User, producer, permission, and product ownership records | Authenticated eligible caller; private Debian analyzer URL and shared secret. |
| Media tools | `ig-analyze-comments`, `ig-list-media` | User and Instagram analysis records | Authenticated caller; Instagram access token on server. |
| AI | `kairen-gemini` | User and permission records | Authenticated caller; model/provider keys on server. |
| Operations | `server-status` | Authenticated profile, then live status from MysAuth Cloud `/api/server-status` | Admin role is checked in Supabase and again by Cloud. `CLOUD_HIDDENROOM_URL` must be HTTPS; the incoming bearer is forwarded to the Cloud endpoint. The function no longer returns fixed sample metrics. |

## What this map does not establish

- It does not prove every function has correct grants, role checks, or signature handling.
- It does not define a stable external API versioning policy.
- It does not show a general business-tenant ID or per-business provider credentials.
- It does not make an Edge Function independently deployable while its tables, RPCs, Storage, or Supabase Auth dependencies remain project-specific.

The next useful automation is a local static check that compares each function's declared env names, caller references, and migrations. Add it only if it saves repeated review work and can run without exposing secrets.
