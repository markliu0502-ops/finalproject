import "server-only";

export function isAggregationAdmin(email: string | null | undefined) {
  const allowedEmails = process.env.AGGREGATION_ADMIN_EMAILS?.split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return Boolean(
    email &&
      allowedEmails?.length &&
      allowedEmails.includes(email.toLowerCase()),
  );
}

export function hasConfiguredAggregationAdmins() {
  return Boolean(
    process.env.AGGREGATION_ADMIN_EMAILS?.split(",").some((email) => email.trim()),
  );
}
