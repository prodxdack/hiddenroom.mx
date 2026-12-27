# Multi-Installation Update Distribution

Status: proposed operating model. This document does not claim that an update service or deployment pipeline exists.

## Design

Keep one source codebase and create an immutable release artifact once. Deploy that same release to independent business installations. Keep each installation's brand settings, project reference, provider-secret references, customer data, and domain separate from the code artifact.

The deployment mechanism is an operator/release pipeline, not the public business setup UI. The setup UI configures one business. The release pipeline upgrades existing installations.

## Minimal inventory

Track one row per installation:

- opaque installation ID and business label;
- deployment target/domain and project reference;
- current frontend/app release and current database migration;
- enabled module IDs and supported release channel;
- last deployment, last health check, and current rollout status;
- references to deployment credentials/secrets, never credential values.

Record a release manifest with:

- release version and immutable artifact/checksum;
- module versions included;
- minimum/maximum compatible migration versions;
- required configuration keys and migration notes;
- verification and rollback instructions.

## Rollout

1. Build and validate the artifact once.
2. Preflight each target: configuration completeness, current migration state, backups, and health endpoint.
3. Deploy to the internal installation, then one canary business installation.
4. Verify route health, expected module version, permissions, and a harmless end-to-end flow.
5. Roll out to a small cohort, record per-install outcomes, then continue to the remaining installations.
6. Stop on the first failed gate; retry only after diagnosis. Keep a clear operator action to pause, resume, or roll back.

A feature flag or channel can delay a customer's update, but do not fork their code. Per-install version pinning should be time-limited and visible in the inventory.

## Schema and compatibility

- Prefer additive, idempotent migrations that work with both the old and new app release.
- Deploy code that tolerates the old and expanded schema; only remove obsolete fields in a later release after all installations have advanced.
- Track migrations per project and block dependent code from deploying ahead of its required migration.
- Keep database rollback procedures explicit. Do not assume reversing an app artifact reverses data safely.
- Never run production migrations, function deploys, or secret changes without the authorization and safeguards in root `AGENTS.md`.

## Secrets and business configuration

- Build artifacts contain no project-specific secrets.
- Store each installation's Supabase and provider credentials in that installation's server-side secret store or deployment environment.
- The registry stores secret references and presence/status only.
- Reapply or rotate secrets only through a separately authorized operation. Never log or fetch secret values into a rollout dashboard.

## First practical implementation

Do not build a general deployment control plane first. After the Store pilot is proven locally, demonstrate the process with two non-production installations using one release artifact and separate config. If that is repeatable, automate the existing operator steps in CI with per-install status and stop-on-failure. Add a UI only when the installation count makes the operator workflow painful.

## Future Debian services

For services hosted on Debian, deploy a versioned service artifact independently from static frontend and Supabase migrations. Require health checks, managed secrets, service supervision, logs/alerts, tested backup/restore where state is owned, and an explicit rollback. Keep the same module-facing API while changing its backend adapter.
