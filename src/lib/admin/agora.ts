import "server-only";

export function isAgoraModerator(email: string | null | undefined) {
  if (!email) {
    return false;
  }

  const moderators = (process.env.AGORA_MODERATOR_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return moderators.includes(email.toLowerCase());
}
