import { useState, useEffect } from "react";
import axios from "axios";
import Header from "../../../components/common/Header";

function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const token = localStorage.getItem("olqinsight_token");
        const res = await axios.get(`${BASE_URL}/api/profile/details`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setProfile(res.data);
      } catch (err) {
        console.error("Failed to load student profile details:", err);
        setError("Failed to retrieve student profile. Please verify your connection.");
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, []);

  const getInitials = (name) => {
    if (!name) return "U";
    const parts = name.trim().split(" ");
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    const options = { day: '2-digit', month: 'short', year: 'numeric' };
    return date.toLocaleDateString('en-GB', options);
  };

  if (loading) {
    return (
      <div className="layout-container" style={{ textAlign: "center", marginTop: "100px" }}>
        <h2 className="tech-text">Querying SSB Dossier Storage...</h2>
        <p className="form-feedback">Compiling your performance trends and credit ledger. Please wait.</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="layout-container" style={{ textAlign: "center", marginTop: "100px" }}>
        <Header />
        <div className="card shadow-md" style={{ maxWidth: "500px", margin: "0 auto", padding: "var(--space-md)" }}>
          <h2 style={{ color: "var(--color-danger)" }}>Access Error</h2>
          <p className="form-feedback" style={{ margin: "var(--space-md) 0" }}>{error || "Could not retrieve student credentials."}</p>
        </div>
      </div>
    );
  }

  const { user, totalTests, streak, testHistory } = profile;

  return (
    <div className="layout-container">
      <Header />

      <main style={{ marginTop: "var(--space-md)" }}>
        {/* Core Profile Dossier Card */}
        <div className="card card-dossier" style={{ marginBottom: "var(--space-lg)" }}>
          <div className="card-dossier-inner">
            <div className="card-header" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "var(--space-sm)" }}>
              <h1 className="card-title" style={{ fontSize: "var(--font-size-xl)", margin: 0 }}>Candidate Profile Dossier</h1>
              <span className="badge badge-outline badge-info">{user.role} profile</span>
            </div>

            <div className="card-body" style={{ display: "flex", gap: "var(--space-lg)", flexWrap: "wrap", alignItems: "center" }}>
              {/* Profile Avatar */}
              <div>
                {user.avatarUrl ? (
                  <img 
                    src={user.avatarUrl} 
                    alt={user.name} 
                    style={{ width: "80px", height: "80px", borderRadius: "50%", border: "3px solid var(--color-primary)", objectFit: "cover" }}
                  />
                ) : (
                  <div style={{ width: "80px", height: "80px", borderRadius: "50%", backgroundColor: "var(--color-primary)", color: "var(--color-text-light)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--font-size-xxl)", fontWeight: "bold" }}>
                    {getInitials(user.name)}
                  </div>
                )}
              </div>

              {/* Bio Details */}
              <div style={{ flex: 1, minWidth: "250px" }}>
                <div style={{ marginBottom: "var(--space-xs)" }}>
                  <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", display: "block" }}>FULL NAME</span>
                  <strong style={{ fontSize: "var(--font-size-lg)", color: "var(--color-text-primary)" }}>{user.name}</strong>
                </div>
                <div style={{ marginBottom: "var(--space-xs)" }}>
                  <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", display: "block" }}>EMAIL ADDRESS</span>
                  <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{user.email}</span>
                </div>
                <div>
                  <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", display: "block" }}>AUTHENTICATION CHANNEL</span>
                  <span className="badge badge-muted" style={{ textTransform: "uppercase" }}>{user.authProvider}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Metrics Panel */}
        <div className="form-grid form-grid-3" style={{ marginBottom: "var(--space-lg)" }}>
          {/* Metric 1: Tests Attempted */}
          <div className="card" style={{ backgroundColor: "var(--color-bg-surface)", border: "1px solid var(--color-border)" }}>
            <div className="card-body" style={{ textAlign: "center", padding: "var(--space-md)" }}>
              <span className="tech-text" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", display: "block" }}>TESTS ATTEMPTED</span>
              <h2 style={{ fontSize: "var(--font-size-xxxl)", margin: "var(--space-xxs) 0", color: "var(--color-primary)" }}>
                {totalTests}
              </h2>
              <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>All Modules combined</span>
            </div>
          </div>

          {/* Metric 2: Credits Remaining */}
          <div className="card" style={{ backgroundColor: "var(--color-bg-surface)", border: "1px solid var(--color-border)" }}>
            <div className="card-body" style={{ textAlign: "center", padding: "var(--space-md)" }}>
              <span className="tech-text" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", display: "block" }}>CREDITS REMAINING</span>
              <h2 style={{ fontSize: "var(--font-size-xxxl)", margin: "var(--space-xxs) 0", color: "var(--color-accent)" }}>
                {user.credits ?? 0}
              </h2>
              <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>Active run allowance</span>
            </div>
          </div>

          {/* Metric 3: Consecutive Streak */}
          <div className="card" style={{ backgroundColor: "var(--color-bg-surface)", border: "1px solid var(--color-border)" }}>
            <div className="card-body" style={{ textAlign: "center", padding: "var(--space-md)" }}>
              <span className="tech-text" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", display: "block" }}>CURRENT STREAK</span>
              <h2 style={{ fontSize: "var(--font-size-xxxl)", margin: "var(--space-xxs) 0", color: "var(--color-success)" }}>
                🔥 {streak} {streak === 1 ? "Day" : "Days"}
              </h2>
              <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>Consecutive activity streak</span>
            </div>
          </div>
        </div>

        {/* Test History Dossier Logs Table */}
        <div className="card card-dossier" style={{ marginBottom: "var(--space-xl)" }}>
          <div className="card-dossier-inner">
            <div className="card-header" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "var(--space-sm)" }}>
              <h3 className="card-title" style={{ fontSize: "var(--font-size-md)", margin: 0 }}>SSB Diagnostic History Logs</h3>
            </div>
            
            <div className="card-body" style={{ padding: 0, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--font-size-sm)" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--color-border-dark)", backgroundColor: "var(--color-bg-muted)" }}>
                    <th style={{ padding: "var(--space-sm) var(--space-md)", fontFamily: "var(--font-family-technical)", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>TEST SYSTEM</th>
                    <th style={{ padding: "var(--space-sm) var(--space-md)", fontFamily: "var(--font-family-technical)", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", textAlign: "center" }}>ATTEMPTS</th>
                    <th style={{ padding: "var(--space-sm) var(--space-md)", fontFamily: "var(--font-family-technical)", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>LAST RUN ATTEMPT</th>
                    <th style={{ padding: "var(--space-sm) var(--space-md)", fontFamily: "var(--font-family-technical)", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", textAlign: "right" }}>OUTCOME / LATEST RATING</th>
                  </tr>
                </thead>
                <tbody>
                  {testHistory.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid var(--color-border)" }} className="table-row-hover">
                      <td style={{ padding: "var(--space-sm) var(--space-md)", fontWeight: "bold", color: "var(--color-text-primary)" }}>{row.test}</td>
                      <td style={{ padding: "var(--space-sm) var(--space-md)", textAlign: "center", fontWeight: "700" }}>{row.attempts}</td>
                      <td style={{ padding: "var(--space-sm) var(--space-md)" }}>{row.lastAttempt ? formatDate(row.lastAttempt) : "Never Attempted"}</td>
                      <td style={{ padding: "var(--space-sm) var(--space-md)", textAlign: "right" }}>
                        <span className="badge badge-outline badge-info" style={{ display: "inline-flex" }}>
                          {row.score}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default ProfilePage;