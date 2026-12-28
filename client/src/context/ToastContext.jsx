import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { ToastContext } from "./useToast";

const DEFAULT_DURATION = {
  success: 3800,
  info: 4200,
  warning: 5500,
  error: 0, // Important errors stay visible until dismissed
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const counterRef = useRef(0);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, options = {}) => {
      const text = typeof message === "string" ? message.trim() : "";
      if (!text) return null;

      const type = options.type || "info";
      const duration =
        typeof options.duration === "number"
          ? options.duration
          : DEFAULT_DURATION[type] ?? DEFAULT_DURATION.info;

      let createdId = null;

      setToasts((prev) => {
        // Dedupe identical active toast messages to avoid spam
        const existing = prev.find((t) => t.type === type && t.message === text);
        if (existing) {
          createdId = existing.id;
          return prev;
        }
        counterRef.current += 1;
        const id = `toast-${counterRef.current}-${Date.now()}`;
        createdId = id;
        const next = [...prev, { id, type, message: text, title: options.title || "" }];
        return next.slice(-4);
      });

      if (createdId && duration > 0) {
        const existingTimer = timersRef.current.get(createdId);
        if (existingTimer) clearTimeout(existingTimer);
        const timer = setTimeout(() => {
          dismissToast(createdId);
        }, duration);
        timersRef.current.set(createdId, timer);
      }

      return createdId;
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const onOffline = () => {
      showToast("You are offline. Some actions will pause until your connection returns.", {
        type: "warning",
        title: "Connection lost",
        duration: 6000,
      });
    };
    const onOnline = () => {
      showToast("Connection restored.", { type: "success", duration: 3000 });
    };
    const onSessionExpired = () => {
      showToast("Your session expired. Sign in again to continue — any local PIQ draft is saved.", {
        type: "warning",
        title: "Session expired",
        duration: 0,
      });
    };
    const onServerWaking = () => {
      showToast("Evaluation server is waking up — retrying automatically…", {
        type: "info",
        title: "Reconnecting",
        duration: 4500,
      });
    };

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    window.addEventListener("olq:session-expired", onSessionExpired);
    window.addEventListener("olq:server-waking", onServerWaking);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("olq:session-expired", onSessionExpired);
      window.removeEventListener("olq:server-waking", onServerWaking);
    };
  }, [showToast]);

  const toast = useMemo(
    () => ({
      success: (msg, opts) => showToast(msg, { ...opts, type: "success" }),
      error: (msg, opts) => showToast(msg, { ...opts, type: "error" }),
      warning: (msg, opts) => showToast(msg, { ...opts, type: "warning" }),
      info: (msg, opts) => showToast(msg, { ...opts, type: "info" }),
    }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast, toast }}>
      {children}
      <div className="olq-toast-region" aria-live="polite" aria-relevant="additions text">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`olq-toast olq-toast-${item.type}`}
            role={item.type === "error" ? "alert" : "status"}
          >
            <div className="olq-toast-body">
              {item.title && <div className="olq-toast-title">{item.title}</div>}
              <div className="olq-toast-message">{item.message}</div>
            </div>
            <button
              type="button"
              className="olq-toast-close"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(item.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
