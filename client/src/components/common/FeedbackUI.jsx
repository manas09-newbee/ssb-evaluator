import { useState, useEffect, useRef } from "react";

export function InlineSpinner({ size = 16, label = "" }) {
  return (
    <span className="olq-spinner-wrap" role={label ? "status" : undefined}>
      <span
        className="olq-spinner"
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
      {label && <span className="olq-sr-only">{label}</span>}
    </span>
  );
}

export function LoadingSkeleton({ variant = "page", label = "Loading content..." }) {
  if (variant === "cards") {
    return (
      <div className="olq-skeleton-grid" role="status" aria-live="polite" aria-busy="true">
        <span className="olq-sr-only">{label}</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="olq-skeleton-card">
            <div className="olq-skeleton-bar olq-skeleton-w-40 olq-skeleton-sm" />
            <div className="olq-skeleton-bar olq-skeleton-w-80 olq-skeleton-lg" />
            <div className="olq-skeleton-bar olq-skeleton-w-100" />
            <div className="olq-skeleton-bar olq-skeleton-w-60" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "rows") {
    return (
      <div className="olq-skeleton-stack" role="status" aria-live="polite" aria-busy="true">
        <span className="olq-sr-only">{label}</span>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="olq-skeleton-row">
            <div className="olq-skeleton-bar olq-skeleton-w-40" />
            <div className="olq-skeleton-bar olq-skeleton-w-20" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="olq-skeleton-page" role="status" aria-live="polite" aria-busy="true">
      <span className="olq-sr-only">{label}</span>
      <div className="olq-skeleton-bar olq-skeleton-w-40 olq-skeleton-title" />
      <div className="olq-skeleton-bar olq-skeleton-w-60 olq-skeleton-sm" />
      <div className="olq-skeleton-card" style={{ marginTop: "var(--space-md)" }}>
        <div className="olq-skeleton-bar olq-skeleton-w-80 olq-skeleton-lg" />
        <div className="olq-skeleton-bar olq-skeleton-w-100" />
        <div className="olq-skeleton-bar olq-skeleton-w-100" />
        <div className="olq-skeleton-bar olq-skeleton-w-60" />
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action = null, compact = false }) {
  return (
    <div className={`olq-empty-state${compact ? " olq-empty-state-compact" : ""}`}>
      <h3 className="olq-empty-title">{title}</h3>
      {description && <p className="olq-empty-desc">{description}</p>}
      {action && <div className="olq-empty-action">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ message, onRetry = null, retryLabel = "Try Again", busy = false }) {
  if (!message) return null;
  return (
    <div className="olq-error-notice" role="alert">
      <div className="olq-error-notice-text">{message}</div>
      {typeof onRetry === "function" && (
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={onRetry}
          disabled={busy}
        >
          {busy ? "Retrying…" : retryLabel}
        </button>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    confirmBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (prevFocus && typeof prevFocus.focus === "function") {
        prevFocus.focus();
      }
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="olq-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="olq-confirm-title"
      aria-describedby="olq-confirm-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel?.();
      }}
    >
      <div className="olq-modal-card">
        <h3 id="olq-confirm-title" className="olq-modal-title">
          {title}
        </h3>
        <p id="olq-confirm-desc" className="olq-modal-desc">
          {message}
        </p>
        <div className="olq-modal-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`btn btn-sm ${danger ? "olq-btn-danger" : "btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <>
                <InlineSpinner size={14} /> Processing…
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder = "Enter password",
  autoComplete = "current-password",
  required = false,
  disabled = false,
  maxLength = 128,
  ariaInvalid = false,
  ariaDescribedBy,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="olq-password-wrap">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        className="form-control olq-password-input"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        maxLength={maxLength}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
      />
      <button
        type="button"
        className="olq-password-toggle"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        disabled={disabled}
      >
        {visible ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
