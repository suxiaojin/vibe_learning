export const guestLearningCookie = "vl_guest_learning";
export const guestChallengeQuotaCookie = "vl_guest_challenge_quota";
export const guestLearningLifetimeSeconds = 14 * 24 * 60 * 60;

export function isGuestLearningToken(value: string | undefined): value is string {
  return value !== undefined && /^[a-f0-9]{64}$/.test(value);
}

export function guestLearningCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    maxAge: guestLearningLifetimeSeconds,
    path: "/"
  };
}
