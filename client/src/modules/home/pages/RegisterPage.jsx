import { useState, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../../../context/useAuth";
import { useToast } from "../../../context/useToast";
import { InlineSpinner, PasswordInput } from "../../../components/common/FeedbackUI";
import {
  getApiErrorMessage,
  validateEmail,
  getPasswordStrength,
  getPasswordRequirements,
} from "../../../utils/apiError";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const from = location.state?.from?.pathname || "/";

  const strength = useMemo(
    () => getPasswordStrength(formData.password),
    [formData.password]
  );
  const requirements = useMemo(
    () => getPasswordRequirements(formData.password),
    [formData.password]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (name === "password" && fieldErrors.confirmPassword) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
    }
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const nextErrors = {};
    const trimmedName = formData.name.trim();
    if (trimmedName.length < 2) {
      nextErrors.name = "Please enter your full name (at least 2 characters).";
    }
    const emailErr = validateEmail(formData.email);
    if (emailErr) nextErrors.email = emailErr;
    if (formData.password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters long.";
    }
    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (formData.password !== formData.confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      const res = await axios.post(`${BASE_URL}/api/auth/register`, {
        name: trimmedName,
        email: formData.email.trim(),
        password: formData.password,
      });
      setSession(res.data);
      toast.success("Account created. Welcome to OLQInsight.");
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const mismatchLive =
    formData.confirmPassword.length > 0 &&
    formData.password !== formData.confirmPassword;

  return (
    <div className="layout-container" style={{ maxWidth: "480px", marginTop: "var(--space-xxl)" }}>
      <div className="card card-dossier">
        <div className="card-dossier-inner">
          <div className="card-header">
            <h1 className="card-title">Register Account</h1>
            <span className="badge badge-info">OLQInsight</span>
          </div>

          <form onSubmit={handleSubmit} className="card-body" noValidate>
            {error && (
              <div
                className="olq-error-notice"
                role="alert"
                style={{ marginBottom: "var(--space-md)" }}
              >
                <span className="olq-error-notice-text">{error}</span>
              </div>
            )}

            <div className={`form-group${fieldErrors.name ? " form-group-error" : ""}`}>
              <label className="form-label form-label-required" htmlFor="register-name">
                Full Name
              </label>
              <input
                id="register-name"
                className="form-control"
                type="text"
                name="name"
                autoComplete="name"
                maxLength={100}
                required
                disabled={loading}
                onChange={handleChange}
                value={formData.name}
                placeholder="e.g. Mohit Sharma"
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={fieldErrors.name ? "register-name-error" : undefined}
              />
              {fieldErrors.name && (
                <span id="register-name-error" className="form-feedback form-feedback-error" role="alert">
                  {fieldErrors.name}
                </span>
              )}
            </div>

            <div className={`form-group${fieldErrors.email ? " form-group-error" : ""}`}>
              <label className="form-label form-label-required" htmlFor="register-email">
                Email Address
              </label>
              <input
                id="register-email"
                className="form-control"
                type="email"
                name="email"
                autoComplete="email"
                required
                disabled={loading}
                onChange={handleChange}
                value={formData.email}
                placeholder="e.g. candidate@example.com"
                aria-invalid={Boolean(fieldErrors.email) || undefined}
                aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
              />
              {fieldErrors.email && (
                <span id="register-email-error" className="form-feedback form-feedback-error" role="alert">
                  {fieldErrors.email}
                </span>
              )}
            </div>

            <div className={`form-group${fieldErrors.password ? " form-group-error" : ""}`}>
              <label className="form-label form-label-required" htmlFor="register-password">
                Password
              </label>
              <PasswordInput
                id="register-password"
                name="password"
                autoComplete="new-password"
                required
                disabled={loading}
                onChange={handleChange}
                value={formData.password}
                placeholder="Minimum 8 characters"
                ariaInvalid={Boolean(fieldErrors.password)}
                ariaDescribedBy="register-password-help"
              />

              {formData.password.length > 0 && (
                <div className="olq-strength" id="register-password-help" aria-live="polite">
                  <div className="olq-strength-head">
                    <span>Password strength</span>
                    <strong>{strength.label}</strong>
                  </div>
                  <div className="olq-strength-track">
                    <div
                      className={`olq-strength-fill olq-strength-${strength.level}`}
                      style={{ width: `${(strength.score / 4) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <ul className="olq-pw-checklist" aria-label="Password requirements">
                {requirements.map((req) => (
                  <li key={req.id} className={`olq-pw-req${req.met ? " met" : ""}`}>
                    <span aria-hidden="true">{req.met ? "✓" : "○"}</span>
                    <span>{req.label}</span>
                  </li>
                ))}
              </ul>

              {fieldErrors.password && (
                <span className="form-feedback form-feedback-error" role="alert">
                  {fieldErrors.password}
                </span>
              )}
            </div>

            <div
              className={`form-group${
                fieldErrors.confirmPassword || mismatchLive ? " form-group-error" : ""
              }`}
            >
              <label className="form-label form-label-required" htmlFor="register-confirm">
                Confirm Password
              </label>
              <PasswordInput
                id="register-confirm"
                name="confirmPassword"
                autoComplete="new-password"
                required
                disabled={loading}
                onChange={handleChange}
                value={formData.confirmPassword}
                placeholder="Re-enter your password"
                ariaInvalid={Boolean(fieldErrors.confirmPassword || mismatchLive)}
                ariaDescribedBy={
                  fieldErrors.confirmPassword || mismatchLive
                    ? "register-confirm-error"
                    : undefined
                }
              />
              {(fieldErrors.confirmPassword || mismatchLive) && (
                <span
                  id="register-confirm-error"
                  className="form-feedback form-feedback-error"
                  role="alert"
                >
                  {fieldErrors.confirmPassword || "Passwords do not match."}
                </span>
              )}
            </div>

            <button
              className="btn btn-primary btn-lg"
              style={{ width: "100%", marginTop: "var(--space-md)" }}
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <InlineSpinner size={16} /> Creating account…
                </>
              ) : (
                "Create Account"
              )}
            </button>

            <div style={{ marginTop: "var(--space-md)", textAlign: "center" }} className="tech-text">
              Already registered?{" "}
              <Link
                to="/login"
                state={{ from: location.state?.from }}
                style={{ textDecoration: "underline" }}
              >
                Log In
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;