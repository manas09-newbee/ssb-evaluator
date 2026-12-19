/**
 * Feature flags for OLQInsight release control.
 * The preserved 1-v-1 Live AI Interview remains fully functional at /interview
 * and /api/interview/*, and is hidden from primary candidate entry points unless
 * VITE_ENABLE_LIVE_INTERVIEW="true" (or accessed directly with ?mode=live).
 */
export const LIVE_INTERVIEW_ENABLED =
  import.meta.env.VITE_ENABLE_LIVE_INTERVIEW === "true";
