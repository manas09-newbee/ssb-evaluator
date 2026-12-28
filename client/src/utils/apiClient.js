import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "";
const TOKEN_KEY = "olqinsight_token";

const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const IDEMPOTENT_METHODS = new Set(["get", "head", "options"]);

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 65000,
});

// Automatically attach Bearer token from localStorage
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && !config.headers?.Authorization && !config.headers?.authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function shouldRetryRequest(error) {
  const config = error?.config;
  if (!config || config.noRetry) return false;

  const maxRetries = typeof config.maxRetries === "number" ? config.maxRetries : 2;
  const currentRetry = config._retryCount || 0;
  if (currentRetry >= maxRetries) return false;

  const method = String(config.method || "get").toLowerCase();
  const isSafeMethod = IDEMPOTENT_METHODS.has(method) || Boolean(config.retryable);
  if (!isSafeMethod) return false;

  // Never retry explicit client 4xx errors or user-cancelled requests
  if (axios.isCancel?.(error) || error.code === "ERR_CANCELED") return false;
  if (error.response && !RETRYABLE_STATUSES.has(error.response.status)) return false;

  // Do not retry non-transient 503 like AI_UNCONFIGURED
  const errCode = error.response?.data?.code;
  if (errCode === "AI_UNCONFIGURED" || errCode === "GOOGLE_AUTH_UNCONFIGURED") {
    return false;
  }

  return true;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (!shouldRetryRequest(error)) {
      return Promise.reject(error);
    }

    const config = error.config;
    config._retryCount = (config._retryCount || 0) + 1;
    const delayMs = config._retryCount === 1 ? 2000 : 4000;

    if (typeof window !== "undefined" && !config.silentRetry) {
      window.dispatchEvent(
        new CustomEvent("olq:server-waking", {
          detail: { attempt: config._retryCount },
        })
      );
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return apiClient(config);
  }
);

let lastWarmUpAt = 0;
const WARMUP_COOLDOWN_MS = 5 * 60 * 1000; // Ping at most once every 5 minutes

/**
 * Fires a lightweight non-blocking GET /health request to wake idle Render instances
 * before the student submits an AI-heavy request (e.g. during login or PPDT writing).
 */
export function warmUpServer(force = false) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (!force && now - lastWarmUpAt < WARMUP_COOLDOWN_MS) return;
  lastWarmUpAt = now;

  fetch(`${BASE_URL}/health`, {
    method: "GET",
    mode: "cors",
    keepalive: true,
  }).catch(() => {
    // Non-blocking best-effort wake-up
  });
}

export { BASE_URL };
export default apiClient;
