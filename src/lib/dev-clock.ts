import "server-only";

const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

export function isLocalDevelopmentRequest(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return false;
  }

  let requestUrl: URL;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return false;
  }

  const hostname = requestUrl.hostname.replace(/^\[|\]$/g, "");
  if (!localHosts.has(hostname)) {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }

  try {
    const originUrl = new URL(origin);
    const originHostname = originUrl.hostname.replace(/^\[|\]$/g, "");
    return localHosts.has(originHostname) && originUrl.origin === requestUrl.origin;
  } catch {
    return false;
  }
}
