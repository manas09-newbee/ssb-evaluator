import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../../../context/useAuth";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const from = location.state?.from?.pathname || "/";

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await axios.post(`${BASE_URL}/api/auth/register`, formData);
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
        setError(err.response?.data?.message || "Registration failed. Try again.");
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
            <h1 className="card-title">Register Account</h1>
            <span className="badge badge-info">OLQInsight</span>
          </div>

          <form onSubmit={handleSubmit} className="card-body">
            {error && (
              <div className="form-feedback form-feedback-error" style={{ marginBottom: "var(--space-md)" }}>
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                className="form-control"
                type="text"
                name="name"
                required
                onChange={handleChange}
                value={formData.name}
                placeholder="e.g. MOHIT SHARMA"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-control"
                type="email"
                name="email"
                required
                onChange={handleChange}
                value={formData.email}
                placeholder="e.g. candidate@example.com"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div style={{ position: "relative" }}>
                <input
                  className="form-control"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  onChange={handleChange}
                  value={formData.password}
                  placeholder="Min 8 characters"
                  minLength="8"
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
              style={{ width: "100%", marginTop: "var(--space-md)" }}
              type="submit"
              disabled={loading}
            >
              {loading ? "Registering..." : "Create Account"}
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