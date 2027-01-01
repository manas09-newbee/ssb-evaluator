import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../../utils/apiClient";
import Header from "../../../components/common/Header";
import { useAuth } from "../../../context/useAuth";
import { useToast } from "../../../context/useToast";
import {
  LoadingSkeleton,
  ErrorNotice,
  EmptyState,
  InlineSpinner,
  PasswordInput,
} from "../../../components/common/FeedbackUI";
import {
  getApiErrorMessage,
  getPasswordStrength,
  getPasswordRequirements,
} from "../../../utils/apiError";
import "../styles/profile.css";

function ProfilePage() {
  const { restoreSession, setSession } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState("");
  const [privacySaving, setPrivacySaving] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joiningBatch, setJoiningBatch] = useState(false);

  // Change password state
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
  });
  const [pwError, setPwError] = useState("");
  const [pwFieldErrors, setPwFieldErrors] = useState({});
  const [pwSaving, setPwSaving] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const loadProfile = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/api/profile/details")
      .then((res) => {
        if (!active) return;
        setProfile(res.data);
        setEditName(res.data?.user?.name || "");
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            "Failed to retrieve your profile. Please verify your connection and retry."
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (saving) return;
    setNameError("");
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setNameError("Name must be at least 2 characters.");
      return;
    }

    try {
      setSaving(true);
      const res = await apiClient.put("/api/profile/details", { name: trimmed });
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
      toast.success("Profile name updated.");
      await restoreSession();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to update profile.");
      setNameError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLeaderboardVisibility = async () => {
    if (privacySaving || !profile?.user) return;
    const currentVisible = profile.user.showOnLeaderboard !== false;
    const nextVisible = !currentVisible;

    try {
      setPrivacySaving(true);
      const res = await apiClient.put("/api/profile/details", {
        showOnLeaderboard: nextVisible,
      });
      const updatedFlag = res.data?.user?.showOnLeaderboard !== false;
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                showOnLeaderboard: updatedFlag,
              },
            }
          : prev
      );
      toast.success(
        updatedFlag
          ? "You are now visible on the Candidate Leaderboard."
          : "You have been hidden from the public Candidate Leaderboard."
      );
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, "Failed to update leaderboard visibility.")
      );
    } finally {
      setPrivacySaving(false);
    }
  };

  const formatLeaderboardAlias = (fullName = "") => {
    const parts = String(fullName || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return "Cadet";
    if (parts.length === 1) return parts[0].slice(0, 24);
    return `${parts[0].slice(0, 20)} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
  };

  const strength = useMemo(
    () => getPasswordStrength(pwForm.newPassword),
    [pwForm.newPassword]
  );
  const requirements = useMemo(
    () => getPasswordRequirements(pwForm.newPassword),
    [pwForm.newPassword]
  );

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwSaving) return;

    const nextErrors = {};
    if (!pwForm.currentPassword) {
      nextErrors.currentPassword = "Enter your current password.";
    }
    if (pwForm.newPassword.length < 8) {
      nextErrors.newPassword = "New password must be at least 8 characters long.";
    } else if (pwForm.newPassword === pwForm.currentPassword) {
      nextErrors.newPassword = "New password must differ from your current password.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setPwFieldErrors(nextErrors);
      setPwError("");
      return;
    }

    setPwFieldErrors({});
    setPwError("");
    setPwSaving(true);

    try {
      const res = await apiClient.put("/api/auth/change-password", {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      if (res.data?.token) {
        setSession(res.data);
      }
      setPwForm({ currentPassword: "", newPassword: "" });
      toast.success("Password updated. Other active sessions have been signed out.");
    } catch (err) {
      setPwError(getApiErrorMessage(err, "Failed to update password. Please try again."));
    } finally {
      setPwSaving(false);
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
      <div className="layout-container profile-page">
        <Header />
        <LoadingSkeleton variant="page" label="Loading your profile and test history..." />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="layout-container profile-page">
        <Header />
        <ErrorNotice
          message={error || "Could not retrieve candidate credentials."}
          onRetry={loadProfile}
          retryLabel="Retry Loading Profile"
        />
      </div>
    );
  }

  const { user, subscriptionSummary, totalTests, streak, testHistory } = profile;
  const dailyUsage = subscriptionSummary?.dailyUsage || {};
  const isPaid = Boolean(subscriptionSummary?.isPaidActive);
  const canChangePassword = user.authProvider !== "google";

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
                  style={{ display: "flex", gap: "var(--space-xs)", flexWrap: "wrap", alignItems: "center" }}
                  noValidate
                >
                  <label htmlFor="profile-edit-name" className="olq-sr-only">
                    Candidate name
                  </label>
                  <input
                    id="profile-edit-name"
                    type="text"
                    className="form-control"
                    style={{ maxWidth: "280px" }}
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      if (nameError) setNameError("");
                    }}
                    placeholder="Candidate Name"
                    maxLength={80}
                    required
                    disabled={saving}
                    aria-invalid={Boolean(nameError) || undefined}
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? (
                      <>
                        <InlineSpinner size={14} /> Saving…
                      </>
                    ) : (
                      "Save"
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setEditing(false);
                      setEditName(user.name || "");
                      setNameError("");
                    }}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                </form>
              )}
              {nameError && (
                <div className="form-feedback form-feedback-error" role="alert" style={{ marginTop: "var(--space-xs)" }}>
                  {nameError}
                </div>
              )}
            </div>

            {!editing && (
              <button
                type="button"
                className="profile-edit-button"
                onClick={() => {
                  setEditName(user.name || "");
                  setNameError("");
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
                  aria-hidden="true"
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
          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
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

          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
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

          <div className="card profile-metric">
            <div className="card-body">
              <span className="profile-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="17" rx="2" />
                  <path d="M16 2v4" />
                  <path d="M8 2v4" />
                  <path d="M3 9h18" />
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
                aria-hidden="true"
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

          {totalTests === 0 ? (
            <EmptyState
              compact
              title="No completed attempts yet"
              description="Start with an SSB Interview Prep workspace, an OIR reasoning run, or a PPDT story evaluation to build your history."
              action={
                <>
                  <Link to="/piq" className="btn btn-primary btn-sm">Open SSB Interview Prep</Link>
                  <Link to="/oir" className="btn btn-outline btn-sm">Start OIR Test</Link>
                  <Link to="/ppdt" className="btn btn-outline btn-sm">Try PPDT</Link>
                </>
              }
            />
          ) : (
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
          )}
        </section>

        {/* Academy Batch Enrollment & Mentor Remarks */}
        <section className="card" style={{ marginTop: "var(--space-lg)" }}>
          <div className="card-header profile-privacy-header">
            <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
              Academy Batch &amp; Mentor Feedback
            </h2>
            <Link to="/academy" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
              Open Academy Portal →
            </Link>
          </div>
          <div className="card-body">
            {profile.academyMembership ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
                  <strong style={{ color: "var(--color-primary)" }}>
                    {profile.academyMembership.academy.name}
                  </strong>
                  {profile.academyMembership.batch && (
                    <span className="badge badge-info">
                      Batch: {profile.academyMembership.batch.name}
                    </span>
                  )}
                  {profile.academyMembership.isMentor && (
                    <span className="badge badge-success">Academy Director / Mentor</span>
                  )}
                </div>

                {profile.mentorRemarks?.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-text-muted)", fontWeight: 700 }}>
                      LATEST MENTOR REMARKS
                    </span>
                    {profile.mentorRemarks.slice(0, 3).map((rm) => (
                      <div
                        key={rm.id}
                        style={{
                          padding: "10px 12px",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid var(--color-border)",
                          borderLeft: "3px solid var(--color-primary)",
                          background: "var(--color-bg-base)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: "4px" }}>
                          <span>
                            <strong>{rm.module}</strong> • {rm.readinessTag}
                          </span>
                          <span>{rm.mentorName}</span>
                        </div>
                        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-primary)" }}>
                          {rm.remark}
                        </div>
                        {rm.actionItem && (
                          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-primary)", marginTop: "4px", fontWeight: 600 }}>
                            Action: {rm.actionItem}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (joiningBatch || joinCode.trim().length < 4) return;
                  setJoiningBatch(true);
                  try {
                    const res = await apiClient.post("/api/academy/join", {
                      joinCode: joinCode.trim(),
                    });
                    toast.success(res.data?.message || "Joined academy batch!");
                    setJoinCode("");
                    await restoreSession();
                    loadProfile();
                  } catch (err) {
                    toast.error(
                      getApiErrorMessage(err, "Invalid batch join code. Check with your mentor.")
                    );
                  } finally {
                    setJoiningBatch(false);
                  }
                }}
                style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}
              >
                <p className="form-feedback" style={{ margin: 0, flex: "1 1 260px" }}>
                  Have a batch join code from your coaching academy? Enter it here to receive live CDS/AFCAT/ICG mocks and mentor remarks.
                </p>
                <input
                  type="text"
                  className="form-control tech-text"
                  style={{ maxWidth: "180px", textTransform: "uppercase", fontWeight: 700 }}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. CDS-7K2M"
                  disabled={joiningBatch}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={joiningBatch || joinCode.trim().length < 4}
                >
                  {joiningBatch ? "Joining…" : "Join Batch"}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Leaderboard Privacy Preference */}
        <section className="card profile-privacy-card" style={{ marginTop: "var(--space-lg)" }}>
          <div className="card-header profile-privacy-header">
            <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
              Leaderboard Visibility
            </h2>
            <Link to="/leaderboard" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
              Open Leaderboard →
            </Link>
          </div>
          <div className="card-body profile-privacy-body">
            <div className="profile-privacy-copy">
              <div className="profile-privacy-status">
                <strong>
                  {user.showOnLeaderboard !== false
                    ? `Visible on Leaderboard as "${formatLeaderboardAlias(user.name)}"`
                    : "Hidden from public Leaderboard"}
                </strong>
                <span
                  className={`badge ${
                    user.showOnLeaderboard !== false ? "badge-success" : "badge-outline"
                  }`}
                >
                  {user.showOnLeaderboard !== false ? "Public" : "Private"}
                </span>
              </div>
              <p className="form-feedback" style={{ margin: "6px 0 0" }}>
                Only your first name and last initial are shown on the merit board — never your email or PIQ answers. Turn this off anytime to opt out of public rankings while still viewing your own stats.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={user.showOnLeaderboard !== false}
              aria-label="Show my progress on the Candidate Leaderboard"
              className={`profile-switch${user.showOnLeaderboard !== false ? " is-on" : ""}`}
              onClick={handleToggleLeaderboardVisibility}
              disabled={privacySaving}
            >
              <span className="profile-switch-thumb" />
            </button>
          </div>
        </section>

        {/* Account Security / Change Password */}
        <section className="card" style={{ marginTop: "var(--space-lg)" }}>
          <div className="card-header">
            <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
              Account Password
            </h2>
          </div>
          <div className="card-body">
            {canChangePassword ? (
              <form onSubmit={handlePasswordChange} noValidate style={{ maxWidth: "460px" }}>
                {pwError && (
                  <div className="olq-error-notice" role="alert" style={{ marginBottom: "var(--space-md)" }}>
                    <span className="olq-error-notice-text">{pwError}</span>
                  </div>
                )}

                <div className={`form-group${pwFieldErrors.currentPassword ? " form-group-error" : ""}`}>
                  <label className="form-label form-label-required" htmlFor="pw-current">
                    Current Password
                  </label>
                  <PasswordInput
                    id="pw-current"
                    name="currentPassword"
                    autoComplete="current-password"
                    value={pwForm.currentPassword}
                    disabled={pwSaving}
                    onChange={(e) => {
                      setPwForm((prev) => ({ ...prev, currentPassword: e.target.value }));
                      setPwFieldErrors((prev) => ({ ...prev, currentPassword: "" }));
                      setPwError("");
                    }}
                    placeholder="Enter current password"
                    ariaInvalid={Boolean(pwFieldErrors.currentPassword)}
                  />
                  {pwFieldErrors.currentPassword && (
                    <span className="form-feedback form-feedback-error" role="alert">
                      {pwFieldErrors.currentPassword}
                    </span>
                  )}
                </div>

                <div className={`form-group${pwFieldErrors.newPassword ? " form-group-error" : ""}`}>
                  <label className="form-label form-label-required" htmlFor="pw-new">
                    New Password
                  </label>
                  <PasswordInput
                    id="pw-new"
                    name="newPassword"
                    autoComplete="new-password"
                    value={pwForm.newPassword}
                    disabled={pwSaving}
                    onChange={(e) => {
                      setPwForm((prev) => ({ ...prev, newPassword: e.target.value }));
                      setPwFieldErrors((prev) => ({ ...prev, newPassword: "" }));
                      setPwError("");
                    }}
                    placeholder="Minimum 8 characters"
                    ariaInvalid={Boolean(pwFieldErrors.newPassword)}
                  />
                  {pwForm.newPassword.length > 0 && (
                    <div className="olq-strength" aria-live="polite">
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
                  <ul className="olq-pw-checklist" aria-label="New password requirements">
                    {requirements.map((req) => (
                      <li key={req.id} className={`olq-pw-req${req.met ? " met" : ""}`}>
                        <span aria-hidden="true">{req.met ? "✓" : "○"}</span>
                        <span>{req.label}</span>
                      </li>
                    ))}
                  </ul>
                  {pwFieldErrors.newPassword && (
                    <span className="form-feedback form-feedback-error" role="alert">
                      {pwFieldErrors.newPassword}
                    </span>
                  )}
                </div>

                <p className="form-feedback" style={{ marginBottom: "var(--space-md)" }}>
                  Changing your password keeps this browser signed in and signs out any other active sessions.
                </p>

                <button type="submit" className="btn btn-primary btn-sm" disabled={pwSaving}>
                  {pwSaving ? (
                    <>
                      <InlineSpinner size={14} /> Updating password…
                    </>
                  ) : (
                    "Update Password"
                  )}
                </button>
              </form>
            ) : (
              <p className="form-feedback" style={{ margin: 0 }}>
                Your account signs in through Google. Manage your password directly in your Google Account settings.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default ProfilePage;