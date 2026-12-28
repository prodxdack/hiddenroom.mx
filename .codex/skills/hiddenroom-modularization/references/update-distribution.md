# Multi-Installation Update Distribution

Status: release planning is implemented; deployment orchestration is not. The validator checks immutable artifact metadata, installation compatibility, canary/cohort ordering, duplicate targets, and pause state. It only prints a plan and never deploys.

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

## Current release-plan validator

Before planning a release, verify that the built local artifact bytes match the SHA-256 recorded in the release manifest:

```sh
node tools/module-releases/verify-artifact.mjs ./release.json ./dist/hiddenroom-1.0.0.tar.gz
```

Replace both paths with the reviewed manifest and the actual locally built artifact. The checksum command reads only the local artifact and does not download or deploy anything. The checked-in example manifest has an intentionally fake digest and is for planner tests only.

Run the dry planner with three JSON files. The checked-in example bundle uses only `.example.test` URLs and synthetic IDs:

```sh
node tools/module-releases/validate-plan.mjs tools/module-releases/examples/release.example.json tools/module-releases/examples/inventory.example.json tools/module-releases/examples/rollout.example.json
```

Copy those files and replace the example values with the reviewed release and installation inventory before planning a real rollout. The example checksum is intentionally fake and does not identify a deployable artifact.

The release file records `schema_version: 1`, a semantic `version`, a `channel`, an HTTPS artifact URL and lowercase SHA-256, a list of `modules` with IDs and versions, and `database.min_migration` / `database.max_migration` as 14-digit migration versions.

Each inventory row records `id`, `project_ref`, HTTPS `target_url`, `current_release`, `current_migration`, `enabled_modules`, `channel`, and `status`. Do not put credentials or secret values in these files.

The rollout file records matching `release_version`, one required `internal_installation`, a non-empty customer `canary` list, ordered `cohorts` with names and installation IDs, `rollback_version`, and optional boolean `paused`. Every selected installation must currently have the declared rollback version installed, so the plan cannot claim a rollback target absent from the inventory. The internal target is planned first and cannot also appear as a customer target. The command rejects unknown/duplicate installations, inactive or incompatible targets, targets with enabled modules missing from the release, and any selected target whose current app version is equal to or newer than the release. It separates the internal validation phase from the customer canary and later cohorts. When paused, the output has no scheduled phases.

CI runs the planner's Node tests, checksum verifier tests, and validates the synthetic example bundle. This is a preflight and ordering check only: it does not build an artifact, read actual installation configuration, inspect backups/health, record outcomes, deploy, or roll back. Those require an approved target inventory and a deployment mechanism.

## Next practical implementation

Do not build a general deployment control plane first. After the Store pilot is proven locally, demonstrate the process with two non-production installations using one release artifact and separate config. If that is repeatable, automate the existing operator steps in CI with per-install status and stop-on-failure. Add a UI only when the installation count makes the operator workflow painful.

## Future Debian services

For services hosted on Debian, deploy a versioned service artifact independently from static frontend and Supabase migrations. Require health checks, managed secrets, service supervision, logs/alerts, tested backup/restore where state is owned, and an explicit rollback. Keep the same module-facing API while changing its backend adapter.
