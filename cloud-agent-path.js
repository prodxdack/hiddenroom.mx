const fs = require("node:fs/promises");
const path = require("node:path");

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function normalizeRequestPath(requestPath) {
  if (!requestPath || requestPath === "/") return "/";
  let normalized = String(requestPath).replace(/\\/g, "/");
  normalized = normalized.replace(/\/+/g, "/");
  if (!normalized.startsWith("/")) normalized = `/${normalized}`;
  if (normalized !== "/" && normalized.endsWith("/")) normalized = normalized.slice(0, -1);
  return normalized;
}

function getTargetPath(root, requestPath) {
  const normalized = normalizeRequestPath(requestPath);
  const rootResolved = path.resolve(root);
  const resolved = path.resolve(rootResolved, `.${normalized}`);
  if (isOutside(rootResolved, resolved)) {
    throw new Error("Invalid cloud path.");
  }
  return resolved;
}

function getSafeChildPath(parentPath, childName) {
  const name = String(childName ?? "").trim();
  if (!name || name === "." || name === ".." || name.includes("/") || name.includes("\\") || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new Error("Invalid file or folder name.");
  }
  const resolvedParent = path.resolve(parentPath);
  const resolvedChild = path.resolve(resolvedParent, name);
  if (path.dirname(resolvedChild) !== resolvedParent) throw new Error("Invalid file or folder path.");
  return resolvedChild;
}

async function assertNoSymlinkTraversal(root, candidatePath) {
  const rootResolved = path.resolve(root);
  const candidateResolved = path.resolve(candidatePath);
  const relative = path.relative(rootResolved, candidateResolved);
  if (isOutside(rootResolved, candidateResolved)) throw new Error("Invalid cloud path.");

  const realRoot = await fs.realpath(rootResolved);
  let current = realRoot;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    let stat;
    try {
      stat = await fs.lstat(current);
    } catch (error) {
      if (error?.code === "ENOENT") return;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error("Cloud paths cannot traverse symbolic links.");
    const realCurrent = await fs.realpath(current);
    const realRelative = path.relative(realRoot, realCurrent);
    if (isOutside(realRoot, realCurrent)) throw new Error("Invalid cloud path.");
    current = realCurrent;
  }
}

module.exports = { assertNoSymlinkTraversal, getSafeChildPath, getTargetPath, normalizeRequestPath };
