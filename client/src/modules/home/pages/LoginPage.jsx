import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../../../context/useAuth";
import { useToast } from "../../../context/useToast";
import { InlineSpinner, PasswordInput } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage, validateEmail } from "../../../utils/apiError";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleStatus, setGoogleStatus] = useState({
    checked: false,
    enabled: false,
    reason: "",
  });

  const from = location.state?.from?.pathname || "/";
  const handleGoogleResponseRef = useRef(null);
  const displayError =
    error ||
    (searchParams.get("expired")
      ? "Your session has expired. Please log in again to continue."
      : "");

  const handleGoogleResponse = useCallback(
    async (response) => {
      setError("");
      setLoading(true);
      try {
        const res = await axios.post(`${BASE_URL}/api/auth/google`, {
          token: response.credential,
        });
        setSession(res.data);
        toast.success("Signed in with Google.");
        navigate(from, { replace: true });
      } catch (err) {
        setError(getApiErrorMessage(err, "Google authentication failed."));
      } finally {
        setLoading(false);
      }
    },
    [from, navigate, setSession, toast]
  );

  useEffect(() => {
    handleGoogleResponseRef.current = handleGoogleResponse;
  }, [handleGoogleResponse]);

  useEffect(() => {
    let cancelled = false;
    const frontendClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

    const initGoogleSignIn = async () => {
      let effectiveClientId = frontendClientId;
      let backendEnabled = true;

      try {
        const cfgRes = await axios.get(`${BASE_URL}/api/auth/config`);
        backendEnabled = Boolean(cfgRes.data?.googleEnabled);
        if (!effectiveClientId && cfgRes.data?.googleClientId) {
          effectiveClientId = cfgRes.data.googleClientId;
        }
      } catch {
        // Ignore config probe failures; fall back to frontend env
      }

      if (cancelled) return;

      if (!effectiveClientId || !backendEnabled) {
        setGoogleStatus({
          checked: true,
          enabled: false,
          reason: !effectiveClientId
            ? "Google Sign-In is unavailable because VITE_GOOGLE_CLIENT_ID is not configured."
            : "Google Sign-In is unavailable because GOOGLE_CLIENT_ID is not configured on the server.",
        });
        return;
      }

      setGoogleStatus({ checked: true, enabled: true, reason: "" });

      const renderGoogleButton = () => {
        const container = document.getElementById("google-btn-container");
        if (window.google && container) {
          container.innerHTML = "";
          window.google.accounts.id.initialize({
            client_id: effectiveClientId,
            callback: (res) => handleGoogleResponseRef.current?.(res),
          });
          window.google.accounts.id.renderButton(container, {
            theme: "outline",
            size: "large",
            width: "250",
          });
        }
      };

      const existingScript = document.getElementById("google-gsi-client");
      if (window.google) {
        renderGoogleButton();
      } else if (existingScript) {
        existingScript.addEventListener("load", renderGoogleButton);
      } else {
        const script = document.createElement("script");
        script.id = "google-gsi-client";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = renderGoogleButton;
        script.onerror = () => {
          if (!cancelled) {
            setGoogleStatus({
              checked: true,
              enabled: false,
              reason: "Could not load Google Sign-In script. Please use email and password.",
            });
          }
        };
        document.body.appendChild(script);
      }
    };

    initGoogleSignIn();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const nextErrors = {};
    const emailErr = validateEmail(formData.email);
    if (emailErr) nextErrors.email = emailErr;
    if (!formData.password) nextErrors.password = "Password is required.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      const res = await axios.post(`${BASE_URL}/api/auth/login`, {
        email: formData.email.trim(),
        password: formData.password,
      });
      setSession(res.data);
      toast.success("Welcome back.");
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Invalid email or password."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="layout-container" style={{ maxWidth: "480px", marginTop: "var(--space-xxl)" }}>
      <div className="card card-dossier">
        <div className="card-dossier-inner">
          <div className="card-header">
            <h1 className="card-title">Dossier Access Log-In</h1>
          </div>

          <div className="card-body">
            {displayError && (
              <div
                className="olq-error-notice"
                role="alert"
                style={{ marginBottom: "var(--space-md)" }}
              >
                <span className="olq-error-notice-text">{displayError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className={`form-group${fieldErrors.email ? " form-group-error" : ""}`}>
                <label className="form-label form-label-required" htmlFor="login-email">
                  Dossier Email
                </label>
                <input
                  id="login-email"
                  className="form-control"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  disabled={loading}
                  onChange={handleChange}
                  value={formData.email}
                  placeholder="candidate@example.com"
                  aria-invalid={Boolean(fieldErrors.email) || undefined}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                />
                {fieldErrors.email && (
                  <span id="login-email-error" className="form-feedback form-feedback-error" role="alert">
                    {fieldErrors.email}
                  </span>
                )}
              </div>

              <div className={`form-group${fieldErrors.password ? " form-group-error" : ""}`}>
                <label className="form-label form-label-required" htmlFor="login-password">
                  Verification Password
                </label>
                <PasswordInput
                  id="login-password"
                  name="password"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  onChange={handleChange}
                  value={formData.password}
                  placeholder="Enter your password"
                  ariaInvalid={Boolean(fieldErrors.password)}
                  ariaDescribedBy={fieldErrors.password ? "login-password-error" : undefined}
                />
                {fieldErrors.password && (
                  <span id="login-password-error" className="form-feedback form-feedback-error" role="alert">
                    {fieldErrors.password}
                  </span>
                )}
              </div>

              <button
                className="btn btn-primary btn-lg"
                style={{ width: "100%", marginTop: "var(--space-sm)" }}
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <InlineSpinner size={16} /> Signing in…
                  </>
                ) : (
                  "Authorize Access"
                )}
              </button>

              <p
                className="form-feedback"
                style={{ textAlign: "center", marginTop: "var(--space-sm)" }}
              >
                Self-service password reset by email is not currently enabled. If you signed up with Google, use Google Sign-In below.
              </p>
            </form>

            <div style={{ margin: "var(--space-md) 0", textAlign: "center" }} className="tech-text">
              OR
            </div>

            {googleStatus.enabled ? (
              <div
                id="google-btn-container"
                style={{ width: "100%", display: "flex", justifyContent: "center" }}
              />
            ) : googleStatus.checked ? (
              <div
                className="form-feedback"
                style={{
                  textAlign: "center",
                  fontSize: "var(--font-size-xs)",
                  color: "var(--color-text-secondary)",
                  padding: "var(--space-xs)",
                  backgroundColor: "var(--color-bg-base)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                {googleStatus.reason}
              </div>
            ) : (
              <div className="tech-text" style={{ textAlign: "center", fontSize: "var(--font-size-xs)" }}>
                Checking Google Sign-In availability...
              </div>
            )}

            <div style={{ marginTop: "var(--space-lg)", textAlign: "center" }} className="tech-text">
              New Candidate?{" "}
              <Link
                to="/register"
                state={{ from: location.state }}
                style={{ textDecoration: "underline" }}
              >
                Register Account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;