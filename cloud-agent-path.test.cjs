const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { assertNoSymlinkTraversal, getSafeChildPath, getTargetPath } = require("./cloud-agent-path");

test("keeps normalized target paths under the configured root", () => {
  const root = path.join(os.tmpdir(), "hiddenroom-cloud-root");
  assert.equal(getTargetPath(root, "/shop/images"), path.join(root, "shop", "images"));
  assert.equal(getTargetPath(root, "/..archive"), path.join(root, "..archive"));
  assert.throws(() => getTargetPath(root, "/../outside"), /Invalid cloud path/);
});

test("rejects unsafe child names", () => {
  assert.throws(() => getSafeChildPath("/tmp/cloud", "../outside"), /Invalid file or folder name/);
  assert.throws(() => getSafeChildPath("/tmp/cloud", "nested/name"), /Invalid file or folder name/);
  assert.equal(getSafeChildPath("/tmp/cloud", "cover.png"), path.join("/tmp/cloud", "cover.png"));
});

test("rejects existing symlinks inside the Cloud root", async () => {
  const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), "hiddenroom-cloud-path-"));
  const root = path.join(temporaryRoot, "root");
  const outside = path.join(temporaryRoot, "outside");
  await fs.mkdir(root);
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, "private.txt"), "synthetic");
  await fs.symlink(outside, path.join(root, "shortcut"), "dir");

  try {
    await assert.rejects(
      assertNoSymlinkTraversal(root, path.join(root, "shortcut", "private.txt")),
      /symbolic links/,
    );
  } finally {
    await fs.rm(temporaryRoot, { recursive: true, force: true });
  }
});

test("worker checks the root and each mutating child path before filesystem access", async () => {
  const source = await fs.readFile(path.join(__dirname, "mysauth-cloud-agent.js"), "utf8");
  const rootGuard = source.indexOf("await assertNoSymlinkTraversal(CLOUD_HIDDENROOM_ROOT, fullPath);");
  const operationSwitch = source.indexOf("switch (action)", rootGuard);
  assert.ok(rootGuard >= 0 && operationSwitch > rootGuard, "worker must check the requested directory before dispatching actions");
  assert.equal(
    (source.match(/await assertNoSymlinkTraversal\(CLOUD_HIDDENROOM_ROOT, targetPath\);/g) ?? []).length,
    3,
    "upload, folder creation, and delete must check their child path",
  );
});

test("allows ordinary existing paths and missing descendants under the root", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "hiddenroom-cloud-path-"));
  await fs.mkdir(path.join(root, "shop"));
  try {
    await assert.doesNotReject(assertNoSymlinkTraversal(root, path.join(root, "shop")));
    await assert.doesNotReject(assertNoSymlinkTraversal(root, path.join(root, "shop", "new", "file.png")));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
