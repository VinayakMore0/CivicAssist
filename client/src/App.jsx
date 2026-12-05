import React, { useContext } from "react";
import {
  BrowserRouter as Router,
  Route,
  Routes,
  Link,
  useLocation,
} from "react-router-dom";
import HomePage from "./pages/HomePage";
import ReportIssuePage from "./pages/ReportIssuePage";
import IssueDetailPage from "./pages/IssueDetailPage";
import PublicCasePage from "./pages/PublicCasePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AdminDashboard from "./pages/AdminDashboard";
import AnalyticsPage from "./pages/AnalyticsPage";
import InsightsPage from "./pages/InsightsPage";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthContext } from "./contexts/AuthContext";

// FIX: HeaderNav used to be defined INSIDE App(), so React treated it as a brand-new component on
// every render and rebuilt the whole header each time. At top level it is created once.
// It reads the user straight from the context, so App no longer needs to pass anything down.
const HeaderNav = () => {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const onReportPage = location.pathname === "/report";

  return (
    <header className="app-header">
      <div className="logo">
        <Link to="/">Civic Assist</Link>
      </div>

      <nav className="main-nav" aria-label="Main">
        {user ? (
          <>
            <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>
              👋 {user.username || user.email}
            </span>
            {user.role === "Admin" && (
              <Link to="/admin/insights" className="btn btn-secondary">
                📈 Insights
              </Link>
            )}
            {user.role === "Admin" && (
              <Link to="/admin" className="btn btn-secondary">
                🛡 Admin
              </Link>
            )}
            <Link to="/analytics" className="btn btn-secondary">
              📊 Analytics
            </Link>
            {onReportPage ? (
              <Link to="/" className="btn btn-secondary">
                ← Home
              </Link>
            ) : (
              <Link to="/report" className="btn btn-primary">
                + Report Issue
              </Link>
            )}
            <button
              onClick={logout}
              className="btn"
              style={{ color: "var(--danger)" }}
            >
              Sign Out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-secondary">
              Sign In
            </Link>
            <Link to="/register" className="btn btn-primary">
              Get Started
            </Link>
          </>
        )}
      </nav>
    </header>
  );
};

// FIX: unknown URLs used to show a blank page
const NotFound = () => (
  <div style={{ textAlign: "center", padding: "4rem 1rem" }}>
    <h1 style={{ fontSize: "3rem", margin: 0 }}>404</h1>
    <p style={{ color: "var(--text-muted)", margin: "0.5rem 0 1.5rem" }}>
      That page does not exist.
    </p>
    <Link to="/" className="btn btn-primary">
      Back to home
    </Link>
  </div>
);

function App() {
  return (
    <Router>
      <div className="app-container">
        <HeaderNav />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot" element={<ForgotPasswordPage />} />
            <Route path="/reset/:token" element={<ResetPasswordPage />} />
            <Route path="/issue/:issueId" element={<IssueDetailPage />} />
            <Route path="/case/:publicId" element={<PublicCasePage />} />

            {/* Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/report" element={<ReportIssuePage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
            </Route>

            {/* Admin Routes */}
            <Route element={<ProtectedRoute adminOnly={true} />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/insights" element={<InsightsPage />} />
            </Route>

            {/* Anything else */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>

        {/* Footer */}
        <footer
          style={{
            textAlign: "center",
            padding: "2rem",
            borderTop: "1px solid var(--border-light)",
            color: "var(--text-light)",
            fontSize: "0.9rem",
            background: "var(--card-bg)",
          }}
        >
          🌿 <strong style={{ color: "var(--primary)" }}>Civic Assist</strong> —
          Empowering communities to report and resolve civic issues.
        </footer>
      </div>
    </Router>
  );
}

export default App;
