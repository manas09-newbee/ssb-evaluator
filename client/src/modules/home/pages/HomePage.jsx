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

        {/* Card 4: Written Defence Mocks (CDS / AFCAT / Coast Guard) */}
        <div className="card home-card">
          <div className="home-card-header card-header-written">
            <span className="tech-text card-num">WRITTEN ENTRY • CBT MOCKS</span>
            <h2>CDS, AFCAT &amp; Coast Guard</h2>
          </div>
          <div className="home-card-body">
            <p>
              Attempt timed online mock tests for UPSC CDS (+1/-0.33), IAF AFCAT (+3/-1), and Indian Coast Guard (+1/0), plus live batch tests assigned by your academy mentor with instant section analytics.
            </p>
            <div className="home-card-actions">
              <Link to="/written" className="btn btn-primary btn-lg home-btn">
                Launch Written Mocks
              </Link>
            </div>
          </div>
        </div>
      </main>

      <section className="home-banners-grid" aria-label="Leaderboard and Academy Portal">
        <div className="home-leaderboard-banner">
          <div className="home-leaderboard-copy">
            <span className="tech-text card-num">ALL-INDIA MERIT BOARD</span>
            <h2>Candidate Leaderboard</h2>
            <p>
              Compare Overall SSB Readiness, Written Mock accuracy, OIR ratings, PPDT scores, and streaks nationwide.
            </p>
          </div>
          <Link to="/leaderboard" className="btn btn-outline home-leaderboard-btn">
            View Leaderboard →
          </Link>
        </div>

        <div className="home-leaderboard-banner home-academy-banner">
          <div className="home-leaderboard-copy">
            <span className="tech-text card-num">FOR COACHING ACADEMIES • B2B</span>
            <h2>Academy Command Center</h2>
            <p>
              Manage batches with join codes, push CDS/AFCAT/ICG mocks live, create custom exams, track batch rankings, and post mentor remarks.
            </p>
          </div>
          <Link to="/academy" className="btn btn-primary home-leaderboard-btn">
            Open Academy Portal →
          </Link>
        </div>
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