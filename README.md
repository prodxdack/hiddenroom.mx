# Hidden Room

Hidden Room is a static web app with a Supabase backend. The repository contains the public site and Portal, Store and Beat Store, Tickets, Media, Kairen, ERP/dashboard areas, Cloud, Edge Functions, and supporting services.

The existing implementation was built around Hidden Room. The presence of separate product folders does not mean every capability can already be deployed independently, rebranded by configuration, or isolated for multiple businesses. Use the repo-local `hiddenroom-modularization` Skill and its [module catalog](.codex/skills/hiddenroom-modularization/references/module-catalog.md) to audit reuse boundaries and keep improvements small.

## Store setup

The Store uses Supabase and product-specific payment flows. Beat Store uses Mercado Pago; other products may use Stripe. Read [docs/store-setup.md](docs/store-setup.md) before changing checkout, provider configuration, webhooks, migrations, or fulfillment.

Never put provider secrets or the Supabase service-role key in browser files. Follow [AGENTS.md](AGENTS.md) before running Supabase commands; remote operations require the safeguards and approval described there.
