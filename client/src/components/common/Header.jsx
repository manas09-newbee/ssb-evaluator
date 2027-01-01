import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import DashboardLink from "./DashboardLink";

// Unified, fully responsive SSB platform portal navbar
function Header() {
  const { user: currentUser, authStatus, logout } = useAuth();
  const location = useLocation();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const showDashboardLink = location.pathname !== "/";

  // Close dropdown if clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
  };

  const getInitials = (name) => {
    if (!name) return "U";
    const parts = name.trim().split(" ");
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  return (
    <nav
      className="portal-navbar"
      style={{
        width: "100%",
        maxWidth: "1200px",
        alignSelf: "stretch",
        marginBottom: "var(--space-xl)",
        marginRight: "auto",
        marginLeft: "auto"
      }}
    >
      <div className="olq-header-divider" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", gap: "12px", paddingBottom: "var(--space-md)", borderBottom: "1px solid var(--color-border)" }}>
        <div className="olq-header-left">
          <Link to="/" style={{ textDecoration: "none", flexShrink: 0 }}>
            <h2
              data-brand-logo="true"
              className="tech-text"
              style={{ margin: 0, fontWeight: "800", color: "var(--color-primary)", letterSpacing: "1px", lineHeight: 1.2 }}
            >
              OLQInsight
            </h2>
          </Link>
          {showDashboardLink && <DashboardLink />}
        </div>

        <div className="olq-header-right" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          {authStatus === "loading" ? (
            <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              Syncing...
            </span>
          ) : authStatus === "authenticated" && currentUser ? (
            <>
              <Link
                to="/written"
                className="btn btn-outline btn-sm"
                style={{
                  textDecoration: "none",
                  borderColor: location.pathname.startsWith("/written") ? "var(--color-primary)" : undefined,
                  backgroundColor: location.pathname.startsWith("/written") ? "var(--color-primary-light)" : undefined,
                  color: location.pathname.startsWith("/written") ? "var(--color-primary)" : undefined,
                }}
              >
                Written Mocks
              </Link>
              <Link
                to="/academy"
                className="btn btn-outline btn-sm"
                style={{
                  textDecoration: "none",
                  borderColor: location.pathname === "/academy" ? "var(--color-primary)" : undefined,
                  backgroundColor: location.pathname === "/academy" ? "var(--color-primary-light)" : undefined,
                  color: location.pathname === "/academy" ? "var(--color-primary)" : undefined,
                }}
              >
                Academy
              </Link>
              <Link
                to="/leaderboard"
                className="btn btn-outline btn-sm"
                style={{
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  borderColor: location.pathname === "/leaderboard" ? "var(--color-primary)" : undefined,
                  backgroundColor: location.pathname === "/leaderboard" ? "var(--color-primary-light)" : undefined,
                  color: location.pathname === "/leaderboard" ? "var(--color-primary)" : undefined,
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                  <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                  <path d="M4 22h16" />
                  <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                  <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                  <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                </svg>
                <span>Leaderboard</span>
              </Link>
              <div className="profile-dropdown-container" ref={dropdownRef} style={{ position: "relative" }}>
              <div
                className="profile-trigger"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-xs)",
                  cursor: "pointer",
                  userSelect: "none",
                  transition: "opacity var(--transition-fast)"
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = "0.85"; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = "1"; }}
              >
                {currentUser?.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    style={{ width: "32px", height: "32px", borderRadius: "50%", border: "2px solid var(--color-primary)", objectFit: "cover" }}
                  />
                ) : (
                  <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "var(--color-primary)", color: "var(--color-text-light)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "bold", fontFamily: "var(--font-family-technical)" }}>
                    {getInitials(currentUser?.name || currentUser?.email)}
                  </div>
                )}
                <span className="tech-text user-name-display" style={{ fontWeight: "700", color: "var(--color-text-primary)", fontSize: "var(--font-size-sm)" }}>
                  {currentUser?.name || "Candidate"}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--color-text-secondary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    transition: "transform var(--transition-fast)",
                    transform: dropdownOpen ? "rotate(180deg)" : "none"
                  }}
                >
                  <path d="m6 9 6 6 6-6"/>
                </svg>
              </div>

              {dropdownOpen && (
                <div
                  className="card shadow-lg"
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 8px)",
                    zIndex: 1000,
                    width: "240px",
                    backgroundColor: "var(--color-bg-surface)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "6px",
                    boxShadow: "0 10px 15px -3px rgba(61, 82, 67, 0.08), 0 4px 6px -2px rgba(61, 82, 67, 0.05)",
                    padding: "0",
                    overflow: "hidden"
                  }}
                >
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--color-border)", textAlign: "left" }}>
                    <div className="tech-text" style={{ fontSize: "10px", color: "var(--color-text-muted)", letterSpacing: "0.5px", textTransform: "uppercase" }}>Logged In As</div>
                    <div className="tech-text" style={{ fontWeight: "600", color: "var(--color-text-primary)", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", marginTop: "2px", fontSize: "13px" }}>{currentUser?.email || ""}</div>
                  </div>

                  <div style={{ padding: "4px 0" }}>
                    <Link
                      to="/profile"
                      onClick={() => setDropdownOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 16px",
                        color: "var(--color-text-secondary)",
                        textDecoration: "none",
                        transition: "background-color var(--transition-fast)",
                        fontSize: "13px"
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-bg-muted)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-text-muted)" }}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      <span style={{ fontWeight: "500" }}>View Profile</span>
                    </Link>

                    <Link
                      to="/written"
                      onClick={() => setDropdownOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 16px",
                        color: "var(--color-text-secondary)",
                        textDecoration: "none",
                        transition: "background-color var(--transition-fast)",
                        fontSize: "13px"
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-bg-muted)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-text-muted)" }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      <span style={{ fontWeight: "500" }}>Written Mocks (CDS/AFCAT/ICG)</span>
                    </Link>

                    <Link
                      to="/academy"
                      onClick={() => setDropdownOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 16px",
                        color: "var(--color-text-secondary)",
                        textDecoration: "none",
                        transition: "background-color var(--transition-fast)",
                        fontSize: "13px"
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-bg-muted)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-text-muted)" }}><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>
                      <span style={{ fontWeight: "500" }}>Academy Portal (B2B)</span>
                    </Link>

                    <Link
                      to="/leaderboard"
                      onClick={() => setDropdownOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 16px",
                        color: "var(--color-text-secondary)",
                        textDecoration: "none",
                        transition: "background-color var(--transition-fast)",
                        fontSize: "13px"
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-bg-muted)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-text-muted)" }}><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                      <span style={{ fontWeight: "500" }}>Leaderboard</span>
                    </Link>

                    {!showDashboardLink && (
                      <Link
                        to="/"
                        onClick={() => setDropdownOpen(false)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          padding: "10px 16px",
                          color: "var(--color-text-secondary)",
                          textDecoration: "none",
                          transition: "background-color var(--transition-fast)",
                          fontSize: "13px"
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-bg-muted)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-text-muted)" }}><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="14" rx="1"/></svg>
                        <span style={{ fontWeight: "500" }}>Dashboard</span>
                      </Link>
                    )}

                    <div style={{ borderTop: "1px solid var(--color-border)", margin: "4px 0" }} />

                    <button
                      onClick={handleLogout}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        width: "100%",
                        padding: "10px 16px",
                        color: "var(--color-danger)",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        transition: "background-color var(--transition-fast)",
                        fontSize: "13px",
                        textAlign: "left"
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--color-danger-bg)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-danger)" }}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
                      <span style={{ fontWeight: "600" }}>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
            </>
          ) : (
            <Link to="/login" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>Login</Link>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Header;