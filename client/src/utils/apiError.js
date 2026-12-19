/**
 * Centralized API error formatting and form validation helpers.
 * Maps HTTP statuses, network failures, and timeouts to calm, actionable
 * user-facing messages without exposing stack traces or internals.
 */

export function getApiErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;

  if (err.code === "ECONNABORTED" || /timeout/i.test(err.message || "")) {
    return "The request took too long and timed out. Please check your connection and try again.";
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "You appear to be offline. Check your internet connection and retry.";
  }

  if (!err.response) {
    return "Could not reach the server. Please check your connection and try again.";
  }

  const status = err.response.status;
  const serverMessage =
    typeof err.response.data?.message === "string"
      ? err.response.data.message.trim()
      : "";

  // Never leak raw stack traces or HTML error pages
  const safeServerMessage =
    serverMessage &&
    serverMessage.length <= 280 &&
    !serverMessage.includes("<!DOCTYPE") &&
    !serverMessage.includes("<html") &&
    !/\n\s+at\s+/.test(serverMessage)
      ? serverMessage
      : "";

  switch (status) {
    case 400:
    case 422:
      return safeServerMessage || "Please review the entered details and try again.";
    case 401:
      return safeServerMessage || "Your session has expired. Please sign in again.";
    case 403:
      return safeServerMessage || "You do not have permission to perform this action.";
    case 404:
      return safeServerMessage || "The requested record could not be found.";
    case 409:
      return safeServerMessage || "This record was updated elsewhere or already exists. Please refresh and retry.";
    case 413:
      return safeServerMessage || "The uploaded file is too large. Please choose a smaller file.";
    case 429:
      return safeServerMessage || "Too many requests right now. Please wait a moment and try again.";
    case 502:
    case 503:
    case 504:
      return safeServerMessage || "The service is temporarily unavailable. Please try again shortly.";
    default:
      if (status >= 500) {
        return safeServerMessage || "A temporary server error occurred. Please try again in a moment.";
      }
      return safeServerMessage || fallback;
  }
}

export function isRetryableError(err) {
  if (!err) return false;
  if (!err.response) return true;
  if (err.code === "ECONNABORTED") return true;
  const status = err.response.status;
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "Email address is required.";
  if (!EMAIL_PATTERN.test(trimmed)) return "Please enter a valid email address.";
  return "";
}

export function getPasswordRequirements(password = "") {
  return [
    { id: "length", label: "At least 8 characters", met: password.length >= 8 },
    { id: "letter", label: "Contains a letter", met: /[A-Za-z]/.test(password) },
    { id: "number", label: "Contains a number", met: /\d/.test(password) },
    { id: "symbol", label: "Contains a symbol (recommended)", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function getPasswordStrength(password = "") {
  if (!password) {
    return { score: 0, label: "", level: "empty" };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length < 8 || score <= 1) {
    return { score: 1, label: "Weak", level: "weak" };
  }
  if (score === 2) {
    return { score: 2, label: "Fair", level: "fair" };
  }
  if (score === 3) {
    return { score: 3, label: "Good", level: "good" };
  }
  return { score: 4, label: "Strong", level: "strong" };
}
