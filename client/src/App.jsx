import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import PIQPage from "./modules/interview/pages/PIQPage";
import HomePage from "./modules/home/pages/HomePage";
import PPDTPage from "./modules/ppdt/pages/PPDTPage";
import InterviewPage from "./modules/interview/pages/InterviewPage";
import AnswerStudioPage from "./modules/answerStudio/pages/AnswerStudioPage";
import LoginPage from "./modules/home/pages/LoginPage";
import RegisterPage from "./modules/home/pages/RegisterPage";
import ProtectedRoute from "./components/common/ProtectedRoute";
import ProfilePage from "./modules/home/pages/ProfilePage";

// OIR Module pages
import OIRHome from "./modules/oir/pages/OIRHome";
import OIRTest from "./modules/oir/pages/OIRTest";
import OIRReport from "./modules/oir/pages/OIRReport";

function App() {
  return (
    <BrowserRouter>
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

          {/* Secured Profile Endpoint */}
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;