import { Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import "../styles/home.css";

function HomePage() {
  return (
    <div className="layout-container home-layout">
      {/* Dynamic unified Portal Header */}
      <Header /> 

      {/* Correct: Keeping home-header dedicated for the center marketing content */}
      <header className="home-header">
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

        {/* Card 3: Stage II SSB Interview Prep */}
        <div className="card home-card">
          <div className="home-card-header card-header-stage2">
            <span className="tech-text card-num">STAGE 2 TESTING</span>
            <h2>SSB Interview Prep</h2>
          </div>
          <div className="home-card-body">
            <p>
              Generate personalized SSB interview questions and model answers from your PIQ. Write, improve and evaluate your own responses with AI-powered preparation assistance.
            </p>
            <div className="home-card-actions">
              <Link to="/piq" className="btn btn-secondary btn-lg home-btn">
                Open SSB Interview Prep
              </Link>
            </div>
          </div>
        </div>
      </main>

      <section className="home-leaderboard-banner" aria-label="Candidate Leaderboard">
        <div className="home-leaderboard-copy">
          <span className="tech-text card-num">MERIT BOARD • LIVE STANDINGS</span>
          <h2>Candidate Leaderboard</h2>
          <p>
            Compare your Overall SSB Readiness, OIR mock accuracy, PPDT composite ratings, and daily consistency streak against fellow candidates.
          </p>
        </div>
        <Link to="/leaderboard" className="btn btn-outline home-leaderboard-btn">
          View Leaderboard →
        </Link>
      </section>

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