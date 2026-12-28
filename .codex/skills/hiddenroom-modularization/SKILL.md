---
name: hiddenroom-modularization
description: "Audit and improve reuse boundaries across Hidden Room modules such as Store, Tickets, Events, Cloud, Portal, Media, APIs, and Edge Functions. Use when turning existing Hidden Room capabilities into configurable modules for another business, reviewing module boundaries, or making small changes that should be completed in one focused prompt."
---

# Hidden Room Modularization

## Goal

Make validated Hidden Room capabilities reusable for another business through configuration and visual theming. Preserve current Hidden Room behavior while doing so. Prefer a small, reviewable change that Codex can complete in one focused prompt; do not turn a feature request into a platform rewrite.

## Required workflow

1. Read the repo's root `AGENTS.md`, `hiddenroom-mysauth-core`, and the area Skills that match the files involved. Read [module-catalog.md](references/module-catalog.md) before cross-module work and [edge-function-map.md](references/edge-function-map.md) before changing an Edge Function or shared API boundary.
2. Inspect the actual implementation and its current callers, routes, database objects, Edge Functions, provider adapters, and tests. Treat the code as authoritative when docs disagree, and record the mismatch.
3. State whether the request is:
   - **configuration**: values, credentials, copy, domain, or visual theme;
   - **module reuse**: packaging an existing capability behind a stable interface;
   - **architecture**: a new shared boundary, tenancy model, or cross-module data flow.
4. Propose the smallest useful change with affected files, behavior to preserve, and a local verification step. If it needs unrelated domains, a new data model, production changes, or broad file moves, split it into a short sequence and implement only the first independently useful slice.
5. Make the change in place. Keep routes and public behavior stable. Avoid mass renames, framework migrations, generic abstraction layers, and duplicate implementations.
6. Keep secrets server-side. Treat client configuration as public. Preserve provider-specific payment flows and authorization boundaries. Do not claim multi-tenant isolation unless the database, authorization, storage, jobs, and functions enforce it.
7. Update the smallest applicable repo Skills and references using `hiddenroom-skill-maintenance`. Update the module catalog only when verified architecture facts change.
8. Keep module contracts independent of a specific hosting provider where practical. Use the current Supabase boundary now; preserve a route to host selected APIs/jobs on Debian later without changing the module's customer-facing contract.
9. Run only the targeted local checks needed for the changed layer. Never deploy, mutate production, or expose credentials as part of modularization.

## Module contract

When documenting or extracting a reusable module, record only verified values for:

- purpose and customer-facing behavior;
- entry routes and owned frontend files;
- database tables/RPCs and Edge Functions;
- external providers and server-side secrets;
- required public configuration and optional brand/theme tokens;
- authorization and data ownership boundaries;
- dependencies on other modules;
- local checks and production setup notes.

Keep business-specific defaults in configuration where safe. Keep domain rules in the module. Keep payment, email, storage, and other vendor calls behind their existing trusted server boundaries. Do not invent a shared config table or tenant ID before confirming the current schema and access model.

## One-prompt sizing

A task is a good one-prompt slice when it has one outcome, a known set of files, no production mutation, and a clear local check. Examples include documenting a module contract, extracting one duplicated helper with unchanged callers, or moving one safe public label/theme value into configuration.

Split the task when it crosses independent domains, needs a new authorization/data model, changes production deployment, or cannot be verified locally. Report the split plainly; do not hide a rebuild inside a "quick modularization."

## Configuration contract

Read [configuration-contract.md](references/configuration-contract.md) before designing a setup screen, brand configuration, provider settings, or module activation flow. Use [new-installation-runbook.md](references/new-installation-runbook.md) for the practical new-business flow and its current exit gates. Read [fresh-install-recovery.md](references/fresh-install-recovery.md) before claiming a new business can be provisioned from a clean project. Read [update-distribution.md](references/update-distribution.md) before planning multi-installation releases or mass updates. Treat it as a proposed interface contract until an implementation and deployment model are selected.

## Completion report

List the change, files, behavior preserved, local checks actually run, remaining dependency, and next smallest slice. Never claim a check passed unless it ran.
