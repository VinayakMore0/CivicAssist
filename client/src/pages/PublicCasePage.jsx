import React, { useState, useEffect, useContext } from "react";
import { useParams, Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { AuthContext } from "../contexts/AuthContext";

const getBadge = (status) => {
  const map = {
    Reported: { bg: "#DBEAFE", color: "#1D4ED8" },
    Acknowledged: { bg: "#FEF3C7", color: "#B45309" },
    "In Progress": { bg: "#FEF3C7", color: "#B45309" },
    Resolved: { bg: "#D1FAE5", color: "#065F46" },
    Rejected: { bg: "#FEE2E2", color: "#B91C1C" },
  };
  return map[status] || { bg: "#F3F4F6", color: "#374151" };
};

const PublicCasePage = () => {
  const { publicId } = useParams();
  const { user } = useContext(AuthContext);
  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setIssue(null);

    const fetchPublicCase = async () => {
      try {
        const response = await api.get(`/issues/public/${publicId}`);
        if (!cancelled) setIssue(response.data);
      } catch (err) {
        if (!cancelled) {
          // FIX: a network failure used to be reported as "Case not found"
          setError(
            err.response?.status === 404
              ? "This case does not exist or is no longer public."
              : getErrorMessage(err, "Case not found or unavailable."),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchPublicCase();
    return () => {
      cancelled = true;
    };
  }, [publicId]);

  // NEW: a useful browser tab title (and a nicer shared link preview in the history)
  useEffect(() => {
    if (!issue) return undefined;
    const previous = document.title;
    document.title = `${issue.title} · Civic Assist`;
    return () => {
      document.title = previous;
    };
  }, [issue]);

  if (loading)
    return (
      <div className="loading-state">
        <div className="loading-spinner"></div>Loading case…
      </div>
    );
  if (error)
    return (
      <div className="empty-state" style={{ color: "var(--danger)" }}>
        <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>🔍</div>
        <p style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
          Case Not Found
        </p>
        <p>{error}</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: "1rem" }}>
          Go to Dashboard
        </Link>
      </div>
    );
  if (!issue) return null;

  const badge = getBadge(issue.status);

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto" }}>
      {/* Header breadcrumb */}
      <div
        style={{
          marginBottom: "1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.75rem",
        }}
      >
        <span
          style={{
            background: "#EEF1E8",
            color: "var(--primary)",
            padding: "0.4rem 1rem",
            borderRadius: "999px",
            fontSize: "0.8rem",
            fontWeight: 700,
          }}
        >
          🌿 Public Case • #{issue.publicId}
        </span>
        <Link
          to="/"
          className="btn btn-secondary"
          style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
        >
          View Dashboard ↗
        </Link>
      </div>

      {/* Main Card */}
      <div
        style={{
          background: "var(--card-bg)",
          borderRadius: "20px",
          overflow: "hidden",
          boxShadow: "0 16px 32px rgba(31,41,55,0.08)",
          border: "1px solid var(--border-light)",
          marginBottom: "2rem",
        }}
      >
        {/* Issue image */}
        {issue.imageUrl && (
          <div
            style={{
              position: "relative",
              height: "300px",
              overflow: "hidden",
            }}
          >
            <img
              src={issue.imageUrl}
              alt={issue.title}
              loading="lazy"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(to top, rgba(0,0,0,0.5), transparent)",
              }}
            />
          </div>
        )}

        <div style={{ padding: "clamp(1.25rem, 4vw, 2.5rem)" }}>
          {/* Status + Category */}
          <div
            style={{
              display: "flex",
              gap: "0.75rem",
              marginBottom: "1.25rem",
              flexWrap: "wrap",
            }}
          >
            {/* FIX: the old code spread {bg, color} into the style, and "bg" is not a CSS property,
                so the badge never had its background colour */}
            <span
              style={{
                background: badge.bg,
                color: badge.color,
                padding: "0.4rem 1rem",
                borderRadius: "999px",
                fontSize: "0.8rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              {issue.status}
            </span>
            {issue.category && (
              <span
                style={{
                  background: "#F3F4F6",
                  color: "var(--text-muted)",
                  padding: "0.4rem 1rem",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                }}
              >
                {issue.category}
              </span>
            )}
          </div>

          {/* Title */}
          <h1
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              marginBottom: "1rem",
              color: "var(--text-main)",
            }}
          >
            {issue.title}
          </h1>

          <p
            style={{
              color: "var(--text-muted)",
              lineHeight: 1.75,
              fontSize: "1.05rem",
              marginBottom: "2rem",
              whiteSpace: "pre-wrap",
            }}
          >
            {issue.description}
          </p>

          {/* Meta grid */}
          <div className="meta">
            <div>
              <div className="meta-label">Location</div>
              <div className="meta-value">{issue.address || "—"}</div>
            </div>
            <div>
              <div className="meta-label">Date Reported</div>
              <div className="meta-value">
                {new Date(issue.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </div>
            </div>
            {issue.priority && (
              <div>
                <div className="meta-label">Priority</div>
                <div className="meta-value">{issue.priority}</div>
              </div>
            )}
            <div>
              <div className="meta-label">Upvotes</div>
              <div className="meta-value">▲ {issue.upvoteCount || 0}</div>
            </div>
          </div>

          {/* Resolution */}
          {issue.status === "Resolved" && issue.resolvedAt && (
            <div
              style={{
                marginTop: "2rem",
                padding: "1.5rem",
                background: "#D1FAE5",
                border: "1px solid #A7F3D0",
                borderRadius: "14px",
              }}
            >
              <p
                style={{
                  fontWeight: 700,
                  color: "#065F46",
                  margin: "0 0 0.5rem",
                  fontSize: "1.05rem",
                }}
              >
                ✅ Issue Resolved
              </p>
              <p
                style={{
                  color: "#065F46",
                  fontSize: "0.9rem",
                  margin: "0 0 0.25rem",
                }}
              >
                {new Date(issue.resolvedAt).toLocaleString()}
              </p>
              {issue.resolutionSummary && (
                <p
                  style={{
                    color: "#065F46",
                    margin: "0.75rem 0 0",
                    lineHeight: 1.6,
                  }}
                >
                  <strong>Summary:</strong> {issue.resolutionSummary}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Evidence (the server only sends public evidence here) */}
      {issue.evidence?.length > 0 && (
        <div
          style={{
            background: "var(--card-bg)",
            borderRadius: "16px",
            padding: "2rem",
            marginBottom: "2rem",
            border: "1px solid var(--border-light)",
          }}
        >
          <h3 style={{ marginBottom: "1.25rem", color: "var(--text-main)" }}>
            📎 Evidence Files
          </h3>
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            {issue.evidence.map((ev) => (
              <div
                key={ev._id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1rem",
                  background: "var(--bg-color)",
                  borderRadius: "12px",
                  border: "1px solid var(--border-light)",
                }}
              >
                {ev.fileType === "image" ? (
                  <img
                    src={ev.url}
                    alt={ev.caption || "Evidence"}
                    loading="lazy"
                    style={{
                      width: "64px",
                      height: "64px",
                      objectFit: "cover",
                      borderRadius: "10px",
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "64px",
                      height: "64px",
                      background: "#FEF3C7",
                      borderRadius: "10px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "2rem",
                      flexShrink: 0,
                    }}
                  >
                    📄
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  {ev.caption && (
                    <p
                      style={{
                        fontWeight: 600,
                        color: "var(--text-main)",
                        margin: "0 0 0.25rem",
                      }}
                    >
                      {ev.caption}
                    </p>
                  )}
                  <a
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: "var(--primary)",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                    }}
                  >
                    View file ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Comments */}
      <div
        style={{
          background: "var(--card-bg)",
          borderRadius: "16px",
          padding: "2rem",
          marginBottom: "2rem",
          border: "1px solid var(--border-light)",
        }}
      >
        <h3 style={{ marginBottom: "1.25rem", color: "var(--text-main)" }}>
          💬 Public Comments
        </h3>
        {!issue.comments?.length ? (
          <p
            style={{
              color: "var(--text-muted)",
              textAlign: "center",
              padding: "1.5rem 0",
            }}
          >
            No public comments yet.
          </p>
        ) : (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            {issue.comments.map((c) => (
              <div
                key={c._id}
                style={{
                  padding: "1.25rem",
                  borderRadius: "12px",
                  background: c.isOfficialUpdate
                    ? "#EEF1E8"
                    : "var(--bg-color)",
                  border: c.isOfficialUpdate
                    ? "1px solid #D3DDC1"
                    : "1px solid var(--border-light)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                    marginBottom: "0.5rem",
                  }}
                >
                  <span
                    style={{
                      fontWeight: 700,
                      color: c.isOfficialUpdate
                        ? "var(--primary)"
                        : "var(--text-main)",
                      fontSize: "0.95rem",
                    }}
                  >
                    {c.author?.username || "Unknown"}
                    {c.isOfficialUpdate && (
                      <span
                        style={{
                          marginLeft: "0.5rem",
                          background: "var(--primary)",
                          color: "#fff",
                          padding: "0.15rem 0.5rem",
                          borderRadius: "6px",
                          fontSize: "0.7rem",
                          fontWeight: 700,
                        }}
                      >
                        OFFICIAL
                      </span>
                    )}
                  </span>
                  <span
                    style={{ color: "var(--text-light)", fontSize: "0.85rem" }}
                  >
                    {new Date(c.createdAt).toLocaleString()}
                  </span>
                </div>
                <p
                  style={{
                    margin: 0,
                    color: "var(--text-muted)",
                    lineHeight: 1.65,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {c.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ textAlign: "center", padding: "2rem 0" }}>
        <p
          style={{
            color: "var(--text-light)",
            fontSize: "0.9rem",
            marginBottom: "1rem",
          }}
        >
          🌿 Powered by{" "}
          <strong style={{ color: "var(--primary)" }}>Civic Assist</strong>
        </p>
        {/* FIX: a logged-in visitor does not need to "register" */}
        <Link to={user ? "/report" : "/register"} className="btn btn-primary">
          {user ? "Report an issue" : "Help your community — Report an issue"}
        </Link>
      </div>
    </div>
  );
};

export default PublicCasePage;
