# Cloud Flow

## List

1. Dashboard calls `cloud-list` with bearer token.
2. Function verifies the Supabase bearer session, reads the caller profile, and requires the admin role.
3. Function inserts `cloud_jobs` row with `action = "list"`.
4. Function waits briefly for agent result.
5. Agent reads filesystem under `CLOUD_HIDDENROOM_ROOT` and writes job result.

## Upload

1. Dashboard uploads file to private `cloud-staging` at `{auth.uid()}/timestamp-random-name`.
2. Dashboard calls `cloud-upload` with filename, staging path, size, MIME, and target path.
3. Function enqueues job.
4. Agent downloads the staged object using service role, validates size, writes inside root, removes staged object, and stores public URL in result.

## Folder/Delete

Functions verify the bearer session and authorize the caller before enqueueing. `cloud-folder` and `cloud-delete` allow the admin role; Academia permission is supported for the Academia path in list/upload/folder. `cloud-delete` accepts only `file` or `folder`. The agent applies lexical root containment for request paths and safe child-name validation before `mkdir`, `rm`, or file deletion. Edge Function authorization tests are not currently wired into CI; run local signed-in/non-admin/admin cases before changing these routes.

## Environment

Required agent env:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CLOUD_HIDDENROOM_ROOT`
- `CLOUD_HIDDENROOM_URL`
- `CLOUD_STAGING_BUCKET`

Optional:

- `CLOUD_JOBS_POLL_INTERVAL_MS`
- `CLOUD_JOBS_BATCH_SIZE`
- `CLOUD_JOBS_LOCK_TIMEOUT_MS`

## Live Debian Notes

For the currently discovered production host, read `hiddenroom-debian-server/references/server-map.md` before remote work. The live agent path is `/home/prodxdack/mysauth-agents/cloud-agent/`, and the desired root is `/home/prodxdack/hiddenroom`.

Known issue from diagnostics: the live `.env` used `CLOUD_ROOT`, while `agent.js` expects `CLOUD_HIDDENROOM_ROOT`; the systemd unit also did not declare `EnvironmentFile`. Fix env loading/name alignment before restarting the service.

