import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/useAuth";

function ProtectedRoute({ children }) {
  const { authStatus, authError, restoreSession } = useAuth();
  const location = useLocation();

  if (authStatus === "loading") {
    return (
      <div className="layout-container" style={{ textAlign: "center", marginTop: "var(--space-xxl)" }}>
        <div className="card card-dossier" style={{ maxWidth: "480px", margin: "0 auto" }}>
          <div className="card-body">
            <h2 className="card-title">Verifying Candidate Session...</h2>
            <p className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
              Restoring dossier authentication. Please wait.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (authStatus === "unavailable") {
    return (
      <div className="layout-container" style={{ textAlign: "center", marginTop: "var(--space-xxl)" }}>
        <div className="card card-dossier" style={{ maxWidth: "520px", margin: "0 auto" }}>
          <div className="card-header">
            <h2 className="card-title">Service Temporarily Unavailable</h2>
          </div>
          <div className="card-body">
            <p className="form-feedback form-feedback-error" style={{ marginBottom: "var(--space-md)" }}>
              {authError || "Could not verify your session because the backend or database is temporarily unreachable."}
            </p>
            <button type="button" className="btn btn-primary" onClick={restoreSession}>
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export default ProtectedRoute;