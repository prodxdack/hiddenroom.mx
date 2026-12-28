# Recovering a reproducible fresh install

## Status

**Not ready for a customer project.** A clean Supabase Local reset stops on the first checked-in migration, `20260606161000_email_is_registered.sql`, because it creates a function that references `public.users`, but the repository has no earlier migration that creates that table. The current production project has the table and a long applied migration history; that does not make the source repository a clean-install baseline.

The Store brand CI test intentionally supplies a synthetic `public.users` table and admin helper. It proves the Store migration and its RLS behavior in isolation. It does not prove that the complete product can bootstrap from this repository.

## Why a one-file patch is unsafe

Adding a guessed `public.users` table would hide the first error while leaving unknown dependencies in subsequent migrations. A complete baseline also needs the correct existing columns, constraints, indexes, policies, helper functions, extensions, storage setup, and migration-history transition. Replaying the current historical migration chain on top of a current-schema dump could apply the same changes twice.

Supabase documents `supabase db pull --remote` as the way to capture an existing project schema into an initial migration. On the initial pull it also asks to mark that baseline as applied in the remote migration history. Do not run that against Hidden Room's production project as an exploratory step; it changes remote migration metadata. See the [Supabase local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows).

## Safe recovery sequence

1. **Keep production read-only.** Use a reviewed schema-only snapshot process. Exclude table data, auth users, secrets, provider values, and customer content. Confirm the snapshot captures public objects, required extensions, custom auth/storage policies, functions, triggers, and grants.
2. **Choose the migration-history transition.** Preserve the existing production history. Define a separate, explicit fresh-install baseline and how future forward migrations reach both existing and new projects. Do not leave two undocumented migration folders or require operators to guess which path to apply.
3. **Rehearse outside production.** In an isolated Supabase Local project, apply the fresh-install baseline and the forward migrations from the chosen cut. Run a full `supabase db reset --local`, then the module RLS tests. Use synthetic identities and data only.
4. **Test the supported modules.** At minimum cover Store checkout tables and admin settings, ticket event scoping and inventory, Cloud jobs/storage ownership, and the shared admin authorization helper. Keep provider secrets unset and do not perform real payments.
5. **Make provisioning repeatable.** Add one versioned command or CI workflow that consumes the reviewed baseline and forward-release bundle, reports missing public and server settings, and never reads production credentials or customer data.
6. **Promote only after review.** First install a disposable non-production project, then canary one approved customer project, then expand by cohort. Keep each project's config and secrets in that project. No automated production rollout exists yet.

## Verified Store authorization boundary

A read-only privilege check on the current Supabase project found that `authenticated` cannot update `public.users` as a table or update its `roles` column, while the profile `display_name` column remains client-updatable. The current `public.is_admin()` helper reads the role from `public.users.roles` under `SECURITY DEFINER` with a fixed `public` search path. Store settings grant authenticated users only column-level updates on the five public brand fields, and RLS calls that helper.

The local Store test independently verifies that a normal authenticated role cannot update `users.roles`, a synthetic non-admin cannot update Store brand settings, an admin can, and `anon` cannot. Repeat the same privilege and role checks against every business project's local baseline before installation. Never treat the Store test fixture as proof that the full product baseline is correct.
