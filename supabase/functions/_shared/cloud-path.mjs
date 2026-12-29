export function normalizeRequestPath(requestPath) {
  if (!requestPath || requestPath === "/") return "/";
  let normalized = String(requestPath).replace(/\\/g, "/");
  normalized = normalized.replace(/\/+/g, "/");
  if (!normalized.startsWith("/")) normalized = `/${normalized}`;
  if (normalized !== "/" && normalized.endsWith("/")) normalized = normalized.slice(0, -1);
  return normalized;
}

export function hasUnsafePathSegment(requestPath) {
  const normalized = normalizeRequestPath(requestPath);
  return normalized.split("/").some((segment) => segment === "." || segment === "..");
}

export function isAcademiaPath(requestPath) {
  const normalized = normalizeRequestPath(requestPath);
  return normalized === "/academia" || normalized.startsWith("/academia/");
}
