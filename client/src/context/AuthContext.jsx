import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import apiClient from "../utils/apiClient";
import { AuthContext } from "./useAuth";

const BASE_URL = import.meta.env.VITE_API_URL || "";
const TOKEN_KEY = "olqinsight_token";
const USER_KEY = "olqinsight_user";

const AUTH_EXEMPT_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/google",
  "/api/auth/config",
  "/api/auth/change-password",
];

function isAuthCredentialEndpoint(url = "") {
  return AUTH_EXEMPT_PATHS.some((path) => url.includes(path));
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem(USER_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [authStatus, setAuthStatus] = useState(() =>
    localStorage.getItem(TOKEN_KEY) ? "loading" : "unauthenticated"
  );
  const [authError, setAuthError] = useState("");
  const isLoggingOutRef = useRef(false);

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setAuthStatus("unauthenticated");
  }, []);

  const setSession = useCallback((payload) => {
    if (!payload?.token) return;
    const { token, ...userData } = payload;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(userData));
    setUser(userData);
    setAuthStatus("authenticated");
    setAuthError("");
  }, []);

  const fetchAndRestoreSession = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setUser(null);
      setAuthStatus("unauthenticated");
      return;
    }

    try {
      const res = await apiClient.get("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const restoredUser = res.data?.user || res.data;
      localStorage.setItem(USER_KEY, JSON.stringify(restoredUser));
      setUser(restoredUser);
      setAuthStatus("authenticated");
      setAuthError("");
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) {
        clearLocalSession();
      } else if (status === 403) {
        clearLocalSession();
        setAuthError(err.response?.data?.message || "Account access is restricted.");
      } else {
        setAuthStatus("unavailable");
        setAuthError(
          err.response?.data?.message ||
            "Service is temporarily unavailable. Your session is preserved — please retry."
        );
      }
    }
  }, [clearLocalSession]);

  const restoreSession = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      setAuthStatus("loading");
      setAuthError("");
    }
    await fetchAndRestoreSession();
  }, [fetchAndRestoreSession]);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return undefined;

    apiClient
      .get("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (!active) return;
        const restoredUser = res.data?.user || res.data;
        localStorage.setItem(USER_KEY, JSON.stringify(restoredUser));
        setUser(restoredUser);
        setAuthStatus("authenticated");
        setAuthError("");
      })
      .catch((err) => {
        if (!active) return;
        const status = err.response?.status;
        if (status === 401) {
          clearLocalSession();
        } else if (status === 403) {
          clearLocalSession();
          setAuthError(err.response?.data?.message || "Account access is restricted.");
        } else {
          setAuthStatus("unavailable");
          setAuthError(
            err.response?.data?.message ||
              "Service is temporarily unavailable. Your session is preserved — please retry."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [clearLocalSession]);

  useEffect(() => {
    const handleUnauthorized = (error) => {
      const status = error.response?.status;
      const requestUrl = error.config?.url || "";
      const hadAuthHeader = Boolean(
        error.config?.headers?.Authorization || error.config?.headers?.authorization
      );

      if (
        status === 401 &&
        hadAuthHeader &&
        !isAuthCredentialEndpoint(requestUrl) &&
        !isLoggingOutRef.current
      ) {
        clearLocalSession();
        window.dispatchEvent(new CustomEvent("olq:session-expired"));
        navigate("/login?expired=true", { replace: true });
      }

      return Promise.reject(error);
    };

    const axiosInterceptorId = axios.interceptors.response.use(
      (response) => response,
      handleUnauthorized
    );
    const clientInterceptorId = apiClient.interceptors.response.use(
      (response) => response,
      handleUnauthorized
    );

    return () => {
      axios.interceptors.response.eject(axiosInterceptorId);
      apiClient.interceptors.response.eject(clientInterceptorId);
    };
  }, [clearLocalSession, navigate]);

  const logout = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    isLoggingOutRef.current = true;
    try {
      if (token) {
        await axios.post(
          `${BASE_URL}/api/auth/logout`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
    } catch (err) {
      console.warn("Server logout notification failed:", err.message);
    } finally {
      clearLocalSession();
      isLoggingOutRef.current = false;
      navigate("/", { replace: true });
    }
  }, [clearLocalSession, navigate]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authStatus,
        authError,
        setSession,
        restoreSession,
        logout,
        isAuthenticated: authStatus === "authenticated",
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
