# Recovering a reproducible fresh install

## Status

**Not ready for a customer project.** A clean Supabase Local reset stops on the first checked-in migration, `20260606161000_email_is_registered.sql`, because it creates a function that references `public.users`, but the repository has no earlier migration that creates that table. The current production project has the table and a long applied migration history; that does not make the source repository a clean-install baseline.

The Store brand CI test intentionally supplies a synthetic `public.users` table and admin helper. It proves the Store migration and its RLS behavior in isolation. It does not prove that the complete product can bootstrap from this repository.

## Why a one-file patch is unsafe

Adding a guessed `public.users` table would hide the first error while leaving unknown dependencies in subsequent migrations. A complete baseline also needs the correct existing columns, constraints, indexes, policies, helper functions, extensions, storage setup, and migration-history transition. Replaying the current historical migration chain on top of a current-schema dump could apply the same changes twice. A read-only comparison with the confirmed project also found applied migration-history entries without matching files in this repo, and repo migrations not recorded in that remote ledger. Reconcile by migration name and actual schema, not by timestamps alone; a schema snapshot cannot restore missing historical SQL or data-migration intent. At this audit checkpoint, the remote ledger has 141 entries and this branch has 126 migration files; 27 remote entries have no file counterpart and 12 repository files are absent from the remote ledger when names are normalized. These counts include branch-only forward migrations and identify drift, not an instruction to apply or delete any migration.

Capture a candidate schema without changing remote migration history by using Supabase's declarative export in an empty temporary directory. First check the CLI version and that the declarative schema commands are supported by the project's `pg-delta` engine. From that directory:

```sh
npx supabase@latest init
npx supabase@latest login
supabase db schema declarative generate --remote=YOUR_PROJECT_REF --experimental --strict-coverage
```

The project ref is in the Supabase Dashboard URL. Run `supabase login` if the CLI is not authenticated. If the project config already enables `experimental.pgdelta`, omit the one-command `--experimental` flag. The command writes per-object SQL under `supabase/schemas` and does not add a row to remote migration history. It requires Docker/a running Docker daemon. If the project uses the legacy `migra` engine, stop; do not run `db pull --declarative`, which can leave local config unusable with that engine. Do not run `db push`, apply migrations, or use `--yes` with a migration-style pull. Zip only the generated `supabase/schemas` directory and share that for review; keep CLI tokens, passwords, `.env` files, data, and secrets private. Declarative export does not capture DML such as Storage bucket rows, so record those requirements separately without bucket contents. Review coverage warnings and custom Auth/Storage policies before adopting the export as a fresh-install baseline. See the [Supabase declarative schema guide](https://supabase.com/docs/guides/local-development/declarative-database-schemas) and [CLI workflow](https://supabase.com/docs/guides/local-development/cli-workflows).

A regular `supabase db pull --remote` creates a migration file and asks whether to record it in remote migration history before writing the local file. Answering **no** aborts and writes nothing, so that mode is not the capture method above. `supabase db dump --remote` does not modify remote history and is schema-only by default, but the CLI excludes managed schemas such as `auth` and `storage` unless handled explicitly. It is not sufficient on its own for this project.

## Safe recovery sequence

1. **Capture a candidate without changing remote state.** In an empty temporary directory, check the CLI version and project's diff engine, then use `supabase db schema declarative generate --remote=YOUR_PROJECT_REF --experimental --strict-coverage` when `pg-delta` is supported. Review the generated `supabase/schemas` files and warnings. The export does not write remote migration history and excludes DML such as Storage bucket rows. Keep the generated files out of the repo until reviewed. They should contain DDL only, no customer rows, Auth users, secrets, provider values, or customer content. Confirm public objects, required extensions, custom Auth/Storage policies, functions, triggers, and grants are covered.
2. **Choose the migration-history transition.** The candidate snapshot is the current schema, not the historical schema before the first migration. Preserve existing production history. Define a separate, explicit fresh-install baseline at a cut, then ensure future forward migrations reach both existing and new projects. Do not replay old migrations over the current snapshot. Do not leave two undocumented migration folders or require operators to guess which path to apply.
3. **Rehearse outside production.** In an isolated Supabase Local project, apply the fresh-install baseline and the forward migrations from the chosen cut. Run a full `supabase db reset --local`, then the module RLS tests. Use synthetic identities and data only.
4. **Test the supported modules.** At minimum cover Store checkout tables and admin settings, ticket event scoping and inventory, Cloud jobs/storage ownership, and the shared admin authorization helper. Keep provider secrets unset and do not perform real payments.
5. **Make provisioning repeatable.** Add one versioned command or CI workflow that consumes the reviewed baseline and forward-release bundle, reports missing public and server settings, and never reads production credentials or customer data.
6. **Promote only after review.** First install a disposable non-production project, then canary one approved customer project, then expand by cohort. Keep each project's config and secrets in that project. No automated production rollout exists yet.

## Verified Store authorization boundary

A read-only privilege check on the current Supabase project found that `authenticated` cannot update `public.users` as a table or update its `roles` column, while the profile `display_name` column remains client-updatable. The current `public.is_admin()` helper reads the role from `public.users.roles` under `SECURITY DEFINER` with a fixed `public` search path. Store settings grant authenticated users only column-level updates on the five public brand fields, and RLS calls that helper.

The local Store test independently verifies that a normal authenticated role cannot update `users.roles`, a synthetic non-admin cannot update Store brand settings, an admin can, and `anon` cannot. Repeat the same privilege and role checks against every business project's local baseline before installation. Never treat the Store test fixture as proof that the full product baseline is correct.
