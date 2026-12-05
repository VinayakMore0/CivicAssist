import React, { useState, useContext } from "react";
import { useNavigate, useLocation, Link, Navigate } from "react-router-dom";
import { AuthContext } from "../contexts/AuthContext";
import { getErrorMessage } from "../services/api";

const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user, login } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();

  // NEW: ProtectedRoute sends people here with state.from = the page they were trying to open.
  // After login we send them back there instead of always going home.
  // (This state is set by our own router, not read from the URL, so it cannot be used for open redirects.)
  const from = location.state?.from;
  const afterLogin = from ? `${from.pathname}${from.search || ""}` : "/";

  // NEW: already signed in? Skip the form. Not while submitting, so the redirect below
  // (to the page they wanted) is not overridden the moment the user becomes available.
  if (user && !submitting) {
    return <Navigate to={afterLogin} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(afterLogin, { replace: true });
    } catch (err) {
      // FIX: the old code said "check your credentials" for EVERY failure, even when the real
      // problem was rate limiting or the server being down.
      const status = err.response?.status;
      setError(
        status === 400 || status === 401
          ? "Incorrect email or password."
          : getErrorMessage(err, "Failed to log in. Please try again."),
      );
      setSubmitting(false);
    }
  };

  return (
    // FIX: 70vh instead of 100vh. The header and footer already take space, so 100vh caused double scrolling.
    <div
      style={{
        minHeight: "70vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg-color)",
        padding: "2rem 1rem",
      }}
    >
      <div style={{ width: "100%", maxWidth: "440px" }}>
        {/* Brand header */}
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>🌿</div>
          <h1
            style={{
              fontSize: "1.8rem",
              fontWeight: 800,
              color: "var(--primary)",
              margin: 0,
              letterSpacing: "-0.04em",
            }}
          >
            Civic Assist
          </h1>
          <p style={{ color: "var(--text-muted)", marginTop: "0.5rem" }}>
            Sign in to your account
          </p>
        </div>

        <div
          style={{
            background: "var(--card-bg)",
            borderRadius: "16px",
            boxShadow: "0 16px 32px rgba(31,41,55,0.08)",
            padding: "2.5rem",
            border: "1px solid var(--border-light)",
          }}
        >
          <h2
            style={{
              textAlign: "center",
              fontSize: "1.5rem",
              marginBottom: "2rem",
              color: "var(--text-main)",
            }}
          >
            Welcome back
          </h2>

          {error && (
            <div
              role="alert"
              style={{
                padding: "0.85rem 1.2rem",
                background: "var(--danger-bg)",
                border: "1px solid #FECACA",
                borderRadius: "10px",
                color: "var(--danger)",
                fontSize: "0.9rem",
                marginBottom: "1.5rem",
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              {/* FIX: label linked to its input (htmlFor/id) and autocomplete hints for password managers */}
              <label htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@example.com"
                autoComplete="email"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            {/* NEW: show/hide password */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.85rem",
                color: "var(--text-muted)",
                marginBottom: "1.25rem",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
                style={{ width: "auto", margin: 0 }}
              />
              Show password
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{
                width: "100%",
                padding: "1rem",
                fontSize: "1rem",
                borderRadius: "12px",
              }}
            >
              {submitting ? "Signing in…" : "Sign In"}
            </button>
          </form>

          <div
            style={{
              textAlign: "center",
              marginTop: "1.5rem",
              fontSize: "0.9rem",
              color: "var(--text-muted)",
            }}
          >
            <Link to="/forgot" style={{ color: "var(--primary)" }}>
              Forgot password?
            </Link>
            <span style={{ margin: "0 0.75rem", color: "var(--border-light)" }}>
              |
            </span>
            <span>
              No account?{" "}
              <Link
                to="/register"
                style={{ color: "var(--primary)", fontWeight: 600 }}
              >
                Register
              </Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
