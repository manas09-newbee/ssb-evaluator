import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { warmUpServer } from "./utils/apiClient";
import PIQPage from "./modules/interview/pages/PIQPage";
import HomePage from "./modules/home/pages/HomePage";
import PPDTPage from "./modules/ppdt/pages/PPDTPage";
import InterviewPage from "./modules/interview/pages/InterviewPage";
import AnswerStudioPage from "./modules/answerStudio/pages/AnswerStudioPage";
import LoginPage from "./modules/home/pages/LoginPage";
import RegisterPage from "./modules/home/pages/RegisterPage";
import ProtectedRoute from "./components/common/ProtectedRoute";
import BrandIntro from "./components/common/BrandIntro";
import ProfilePage from "./modules/home/pages/ProfilePage";

// OIR Module pages
import OIRHome from "./modules/oir/pages/OIRHome";
import OIRTest from "./modules/oir/pages/OIRTest";
import OIRReport from "./modules/oir/pages/OIRReport";
import LeaderboardPage from "./modules/leaderboard/pages/LeaderboardPage";

function getPageTitle(pathname) {
  if (pathname === "/") return "OLQInsight — SSB Preparation Platform";
  if (pathname === "/login") return "Sign In — OLQInsight";
  if (pathname === "/register") return "Create Account — OLQInsight";
  if (pathname === "/ppdt") return "PPDT Screening Evaluator — OLQInsight";
  if (pathname === "/piq") return "Edit PIQ Form — SSB Interview Prep | OLQInsight";
  if (pathname.startsWith("/answer-studio")) return "SSB Interview Prep — OLQInsight";
  if (pathname === "/interview") return "Live AI Interview — OLQInsight";
  if (pathname === "/oir") return "OIR Reasoning System — OLQInsight";
  if (pathname === "/oir/test") return "OIR Test — OLQInsight";
  if (pathname.startsWith("/oir/report")) return "OIR Report — OLQInsight";
  if (pathname === "/leaderboard") return "Candidate Leaderboard — OLQInsight";
  if (pathname === "/profile") return "Candidate Profile — OLQInsight";
  return "OLQInsight";
}

function RouteTitleSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = getPageTitle(pathname);
  }, [pathname]);
  useEffect(() => {
    warmUpServer();
  }, []);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <RouteTitleSync />
      <BrandIntro />
      <ToastProvider>
        <AuthProvider>
          <Routes>
          {/* Public Authentication Endpoints */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Public Homepage Endpoint */}
          <Route path="/" element={<HomePage />} />

          {/* Secured Assessment Flow Endpoints */}
          <Route path="/ppdt" element={<ProtectedRoute><PPDTPage /></ProtectedRoute>} />
          <Route path="/piq" element={<ProtectedRoute><PIQPage /></ProtectedRoute>} />
          <Route path="/answer-studio" element={<ProtectedRoute><AnswerStudioPage /></ProtectedRoute>} />
          <Route path="/answer-studio/:id" element={<ProtectedRoute><AnswerStudioPage /></ProtectedRoute>} />
          <Route path="/interview" element={<ProtectedRoute><InterviewPage /></ProtectedRoute>} />

          {/* Officer Intelligence Rating (OIR) Endpoints */}
          <Route path="/oir" element={<ProtectedRoute><OIRHome /></ProtectedRoute>} />
          <Route path="/oir/test" element={<ProtectedRoute><OIRTest /></ProtectedRoute>} />
          <Route path="/oir/report/:id" element={<ProtectedRoute><OIRReport /></ProtectedRoute>} />

          {/* Candidate Leaderboard & Profile Endpoints */}
          <Route path="/leaderboard" element={<ProtectedRoute><LeaderboardPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;