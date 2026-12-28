import test from "node:test";
import assert from "node:assert/strict";
import { hasUnsafePathSegment, isAcademiaPath, normalizeRequestPath } from "./cloud-path.mjs";

test("normalizes cloud paths without changing safe nested locations", () => {
  assert.equal(normalizeRequestPath("folder\\subfolder//file/"), "/folder/subfolder/file");
  assert.equal(normalizeRequestPath("/"), "/");
  assert.equal(hasUnsafePathSegment("/folder/subfolder/file"), false);
});

test("rejects dot segments after slash normalization", () => {
  assert.equal(hasUnsafePathSegment("/folder/../secret"), true);
  assert.equal(hasUnsafePathSegment("folder\\..\\secret"), true);
  assert.equal(hasUnsafePathSegment("/./secret"), true);
  assert.equal(hasUnsafePathSegment("/folder/.."), true);
});

test("all Cloud file handlers reject unsafe paths before creating jobs", async () => {
  for (const handler of ["cloud-list", "cloud-upload", "cloud-folder", "cloud-delete"]) {
    const sourceUrl = new URL(`../${handler}/index.ts`, import.meta.url);
    const source = await (await import("node:fs/promises")).readFile(sourceUrl, "utf8");
    const guardIndex = source.indexOf("hasUnsafePathSegment(requestedPath)");
    const jobIndex = source.indexOf("await createJob(");
    assert.ok(guardIndex >= 0, `${handler} must invoke the shared path guard`);
    assert.ok(jobIndex > guardIndex, `${handler} must reject unsafe paths before job creation`);
    if (handler !== "cloud-delete") {
      assert.ok(source.includes("isAcademiaPath(requestedPath)"), `${handler} must use the shared Academia path matcher`);
    }
  }
});

test("all Cloud handlers authenticate and authorize callers before creating privileged jobs", async () => {
  for (const handler of ["cloud-list", "cloud-upload", "cloud-folder", "cloud-delete"]) {
    const sourceUrl = new URL(`../${handler}/index.ts`, import.meta.url);
    const source = await (await import("node:fs/promises")).readFile(sourceUrl, "utf8");
    const handlerStart = source.indexOf("Deno.serve(");
    const authIndex = source.indexOf(".auth.getUser()", handlerStart);
    const profileIndex = source.indexOf(".from('users')", handlerStart);
    const accessCheckIndex = handler === "cloud-delete"
      ? source.indexOf("if (!callerProfile || !hasAdminRole(callerProfile.roles))", handlerStart)
      : source.indexOf("if (!isAdmin && !hasAcademiaAdmin)", handlerStart);
    const jobIndex = source.indexOf("await createJob(", handlerStart);

    assert.ok(authIndex > handlerStart, `${handler} must validate the Supabase session`);
    assert.ok(profileIndex > authIndex, `${handler} must resolve the authenticated caller profile`);
    assert.ok(accessCheckIndex > profileIndex, `${handler} must enforce the required role or permission`);
    assert.ok(jobIndex > accessCheckIndex, `${handler} must authorize before creating a service-role job`);
    assert.match(source.slice(handlerStart, jobIndex), /\.eq\('id', callerData\.user\.id\)/, `${handler} must load permissions for the authenticated user`);
  }
});

test("matches the Academia root and descendants without matching similarly named folders", () => {
  assert.equal(isAcademiaPath("/academia"), true);
  assert.equal(isAcademiaPath("/academia/"), true);
  assert.equal(isAcademiaPath("academia\\\\lessons"), true);
  assert.equal(isAcademiaPath("/academia/lesson-1"), true);
  assert.equal(isAcademiaPath("/academia2"), false);
  assert.equal(isAcademiaPath("/other/academia"), false);
});
