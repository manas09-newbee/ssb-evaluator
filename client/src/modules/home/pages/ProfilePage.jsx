import { useState, useEffect } from "react";
import axios from "axios";
import Header from "../../../components/common/Header";
import { useAuth } from "../../../context/useAuth";
import "../styles/profile.css";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function ProfilePage() {
  const { restoreSession } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("olqinsight_token");
    axios
      .get(`${BASE_URL}/api/profile/details`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (!active) return;
        setProfile(res.data);
        setEditName(res.data?.user?.name || "");
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load candidate profile details:", err);
        setError(
          err.response?.data?.message ||
            "Failed to retrieve candidate profile. Please verify your connection."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaveMessage("");
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setSaveMessage("Name must be at least 2 characters.");
      return;
    }

    try {
      setSaving(true);
      const token = localStorage.getItem("olqinsight_token");
      const res = await axios.put(
        `${BASE_URL}/api/profile/details`,
        { name: trimmed },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                name: res.data.user.name,
              },
            }
          : prev
      );
      setEditing(false);
      setSaveMessage("Profile updated.");
      await restoreSession();
    } catch (err) {
      setSaveMessage(err.response?.data?.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const getInitials = (name) => {
    if (!name) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="profile-state layout-container">
        <div className="profile-state-content">
          <h2 className="profile-state-title">Querying SSB Dossier Storage...</h2>
          <p className="form-feedback">
            Compiling your performance trends and activity ledger. Please wait.
          </p>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="profile-state layout-container">
        <Header />
        <div className="profile-error-card card">
          <h2 className="profile-state-title">Access Error</h2>
          <p className="form-feedback">
            {error || "Could not retrieve candidate credentials."}
          </p>
        </div>
      </div>
    );
  }

  const { user, subscriptionSummary, totalTests, streak, testHistory } = profile;
  const dailyUsage = subscriptionSummary?.dailyUsage || {};
  const isPaid = Boolean(subscriptionSummary?.isPaidActive);

  return (
    <div className="layout-container profile-page">
      <Header />

      <main className="profile-main">
        {/* Candidate Information */}
        <section className="profile-dossier">
          <div className="profile-dossier-body">
            <div className="profile-avatar-wrapper">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="profile-avatar" />
              ) : (
                <div className="profile-avatar-placeholder">{getInitials(user.name)}</div>
              )}
            </div>

            <div className="profile-identity">
              {!editing ? (
                <>
                  <div className="profile-field">
                    <strong className="profile-name">{user.name}</strong>
                  </div>
                  <div className="profile-field">
                    <span className="profile-email">{user.email}</span>
                  </div>
                </>
              ) : (
                <form
                  onSubmit={handleSaveProfile}
                  style={{ display: "flex", gap: "var(--space-xs)", flexWrap: "wrap" }}
                >
                  <input
                    type="text"
                    className="form-control"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Candidate Name"
                    maxLength={80}
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setEditing(false);
                      setEditName(user.name || "");
                      setSaveMessage("");
                    }}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                </form>
              )}
              {saveMessage && (
                <div
                  className="tech-text"
                  style={{ marginTop: "var(--space-xs)", fontSize: "var(--font-size-xs)" }}
                >
                  {saveMessage}
                </div>
              )}
            </div>

            {!editing && (
              <button
                type="button"
                className="profile-edit-button"
                onClick={() => {
                  setEditName(user.name || "");
                  setSaveMessage("");
                  setEditing(true);
                }}
              >
                <svg
                  className="profile-edit-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
                Edit Profile
              </button>
            )}
          </div>
        </section>

        {/* Progress Metrics */}
        <section className="form-grid form-grid-3 profile-metrics">
          {/* Tests Attempted */}
          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="5" y="3" width="14" height="18" rx="2" />
                  <path d="M8 7h8" />
                  <path d="M8 11h8" />
                  <path d="M8 15h5" />
                </svg>
              </span>

              <span className="profile-metric-label">Tests Attempted</span>
              <h2 className="profile-metric-value">{totalTests}</h2>
              <span className="profile-metric-description">All modules combined</span>
            </div>
          </div>

          {/* Subscription & Daily Allowance */}
          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <ellipse cx="12" cy="6" rx="7" ry="3" />
                  <path d="M5 6v5c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
                  <path d="M5 11v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
                </svg>
              </span>

              <span className="profile-metric-label">Plan &amp; Daily Usage</span>
              <h2 className="profile-metric-value accent" style={{ textTransform: "capitalize" }}>
                {subscriptionSummary?.tier || "free"}
              </h2>
              <span className="profile-metric-description">
                {isPaid
                  ? subscriptionSummary.subscriptionExpiresAt
                    ? `Active until ${formatDate(subscriptionSummary.subscriptionExpiresAt)}`
                    : "Unlimited Interview & PPDT runs"
                  : `Interview: ${dailyUsage.interviewQuestionsUsed ?? 0}/${
                      dailyUsage.interviewQuestionsLimit ?? 20
                    } | PPDT: ${dailyUsage.ppdtEvaluationsUsed ?? 0}/${
                      dailyUsage.ppdtEvaluationsLimit ?? 10
                    } today`}
              </span>
            </div>
          </div>

          {/* Current Streak */}
          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="4" width="18" height="17" rx="2" />
                  <path d="M16 2v4" />
                  <path d="M8 2v4" />
                  <path d="M3 9h18" />
                  <path d="M8 13h.01" />
                  <path d="M12 13h.01" />
                  <path d="M16 13h.01" />
                  <path d="M8 17h.01" />
                  <path d="M12 17h.01" />
                </svg>
              </span>

              <span className="profile-metric-label">Current Streak</span>
              <h2 className="profile-metric-value success">
                {streak} {streak === 1 ? "Day" : "Days"}
              </h2>
              <span className="profile-metric-description">Consecutive activity streak</span>
            </div>
          </div>
        </section>

        {/* Test History */}
        <section className="profile-history">
          <div className="profile-history-header">
            <div className="profile-history-heading">
              <svg
                className="profile-history-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 3h9l3 3v15H6z" />
                <path d="M15 3v4h4" />
                <path d="M9 12h6" />
                <path d="M9 16h6" />
              </svg>
              <h2 className="profile-history-title">Test History</h2>
            </div>

            <p className="profile-history-subtitle">Your recent activity across all modules</p>
          </div>

          <div className="profile-history-table-wrapper">
            <table className="profile-history-table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Attempts</th>
                  <th>Last Attempt</th>
                  <th>Latest Score</th>
                </tr>
              </thead>

              <tbody>
                {testHistory.map((row, idx) => (
                  <tr key={idx} className="table-row-hover">
                    <td className="profile-history-test">{row.test}</td>
                    <td className="profile-history-attempts">{row.attempts}</td>
                    <td>{row.lastAttempt ? formatDate(row.lastAttempt) : "Never Attempted"}</td>
                    <td className="profile-history-score">
                      <span className="badge badge-outline badge-info">{row.score}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

export default ProfilePage;