import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../../../context/useAuth";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();
  const [searchParams] = useSearchParams();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
        navigate(from, { replace: true });
      } catch (err) {
        const status = err.response?.status;
        if (status === 503) {
          setError(
            err.response?.data?.message ||
              "Authentication service is temporarily unavailable."
          );
        } else {
          setError(err.response?.data?.message || "Google authentication failed.");
        }
      } finally {
        setLoading(false);
      }
    },
    [from, navigate, setSession]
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
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await axios.post(`${BASE_URL}/api/auth/login`, formData);
      setSession(res.data);
      navigate(from, { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 503 || !err.response) {
        setError(
          err.response?.data?.message ||
            "Service is temporarily unavailable. Please try again shortly."
        );
      } else {
        setError(err.response?.data?.message || "Invalid email or password.");
      }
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
              <div className="form-feedback form-feedback-error" style={{ marginBottom: "var(--space-md)" }}>
                {displayError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Dossier Email</label>
                <input
                  className="form-control"
                  type="email"
                  name="email"
                  required
                  onChange={handleChange}
                  value={formData.email}
                  placeholder="candidate@example.com"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Verification Password</label>
                <div style={{ position: "relative" }}>
                  <input
                    className="form-control"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    required
                    onChange={handleChange}
                    value={formData.password}
                    placeholder="••••••••"
                    style={{ paddingRight: "50px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: "absolute",
                      right: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "var(--font-family-technical)",
                      fontSize: "var(--font-size-xs)",
                      color: "var(--color-text-secondary)",
                      fontWeight: "700"
                    }}
                  >
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              <button
                className="btn btn-primary btn-lg"
                style={{ width: "100%", marginTop: "var(--space-sm)" }}
                type="submit"
                disabled={loading}
              >
                {loading ? "Authenticating..." : "Authorize Access"}
              </button>
            </form>

            <div style={{ margin: "var(--space-md) 0", textAlign: "center" }} className="tech-text">
              OR
            </div>

            {googleStatus.enabled ? (
              <div
                id="google-btn-container"
                style={{ width: "100%", display: "flex", justifyContent: "center" }}
              ></div>
            ) : googleStatus.checked ? (
              <div
                className="form-feedback"
                style={{
                  textAlign: "center",
                  fontSize: "var(--font-size-xs)",
                  color: "var(--color-text-secondary)",
                  padding: "var(--space-xs)",
                  backgroundColor: "var(--color-bg-base)",
                  borderRadius: "var(--radius-sm)"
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