const LOCAL_ORIGIN = "https://philosotherapy.invalid";

export function getSafeReturnPath(value: string | null, fallback = "/onboarding") {
  if (!value || !value.startsWith("/")) {
    return fallback;
  }

  try {
    const url = new URL(value, LOCAL_ORIGIN);
    if (url.origin !== LOCAL_ORIGIN) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
