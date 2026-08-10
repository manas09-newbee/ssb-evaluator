import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../styles/home.css";

function HomePage() {
  const navigate = useNavigate();
  const [authStatus, setAuthStatus] = useState("checking");
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("olqinsight_token");
    const userStr = localStorage.getItem("olqinsight_user");

    if (token && userStr) {
      try {
        const parsedUser = JSON.parse(userStr);
        setCurrentUser(parsedUser);
        setAuthStatus("authenticated");
      } catch (e) {
        console.error("Failed to parse user session", e);
        setAuthStatus("unauthenticated");
      }
    } else {
      setAuthStatus("unauthenticated");
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("olqinsight_token");
    localStorage.removeItem("olqinsight_user");
    setAuthStatus("unauthenticated");
    setCurrentUser(null);
    navigate("/");
  };

  return (
    <div className="layout-container home-layout">
      <header className="home-header">
        {/* Responsive, wrapping header layout */}
        <div className="home-header-top">
          <span className="tech-text header-badge">DIPR COMPLIANT DIGITAL ASSESSMENT</span>
          {authStatus === "checking" ? (
            <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              Initializing secure session...
            </span>
          ) : authStatus === "authenticated" ? (
            <div className="home-auth-group" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
              <span className="tech-text user-profile-text" style={{ fontSize: "var(--font-size-sm)", fontWeight: "bold", color: "var(--color-text-primary)" }}>
                CANDIDATE: {currentUser?.name || currentUser?.email || "AUTHENTICATED"}
              </span>
              <button className="btn btn-outline btn-sm home-logout-btn" onClick={handleLogout}>Log Out</button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-outline btn-sm home-login-btn" style={{ textDecoration: "none" }}>Login</Link>
          )}
        </div>
        <h1 className="home-title">OLQInsight</h1>
        <p className="home-subtitle">
          Comprehensive physical prep toolkit modeled after standard Service Selection Board parameters. Utilize dynamic OCR parsing and dynamic conversational AI engines to analyze Officer Like Qualities (OLQ).
        </p>
      </header>

      {/* Main Grid: Cleaned inline styles to let CSS media queries handle responsiveness */}
      <main className="home-grid">
        {/* Card 1: Stage I Screening */}
        <div className="card home-card">
          <div className="home-card-header card-header-stage1">
            <span className="tech-text card-num">STAGE 1 TESTING</span>
            <h2>PPDT Screening Evaluator</h2>
          </div>
          <div className="home-card-body">
            <p>
              Simulate the Picture Perception & Description Test (PPDT). Observe hazy scenario cards under precise timelines, draft your physical narrative on paper, and upload a photograph. Performs instant handwriting transcription, grammar checking, and OLQ rating indicators.
            </p>
            <div className="home-card-actions">
              <Link to="/ppdt" className="btn btn-primary btn-lg home-btn">
                Launch PPDT Module
              </Link>
            </div>
          </div>
        </div>

        {/* Card 2: OIR Intelligence Test */}
        <div className="card home-card">
          <div className="home-card-header card-header-stage1" style={{ backgroundColor: "var(--color-bg-muted)", borderBottom: "2px solid var(--color-border-dark)" }}>
            <span className="tech-text card-num">STAGE 1 COGNITIVE</span>
            <h2>OIR Reasoning System</h2>
          </div>
          <div className="home-card-body">
            <p>
              Test and analyze your Officer Intelligence Rating (OIR). Access Verbal and Non-Verbal reasoning test batteries under standard timer rules. Review category trends, difficulty performance metrics, and explanation logs.
            </p>
            <div className="home-card-actions">
              <Link to="/oir" className="btn btn-accent btn-lg home-btn">
                Launch OIR System
              </Link>
            </div>
          </div>
        </div>

        {/* Card 3: Stage II Interview */}
        <div className="card home-card">
          <div className="home-card-header card-header-stage2">
            <span className="tech-text card-num">STAGE 2 TESTING</span>
            <h2>AI Interviewing Officer</h2>
          </div>
          <div className="home-card-body">
            <p>
              Undergo a customized interactive session. Input personal history into a formal PIQ form to generate a targeted questions stack. Use real-time audio transcription with continuous context-aware follow-up queries and contradiction analysis.
            </p>
            <div className="home-card-actions">
              <Link to="/piq" className="btn btn-secondary btn-lg home-btn">
                Begin AI Interview
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="home-footer">
        <div className="footer-line"></div>
        <p className="tech-text footer-text">
          RESTRICTED CANDIDATE PREPARATION PLATFORM • INTELLECTUAL PROPERTY NOTICE
        </p>
      </footer>
    </div>
  );
}

export default HomePage;