import React, { useState, useEffect, useContext } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { AuthContext } from "../contexts/AuthContext";
import { useToast } from "../hooks/useToast";

const PAGE_SIZE = 12;

// FIX: a local placeholder instead of a photo hotlinked from Unsplash. It cannot fail to load,
// so the old onError handler can no longer end up in a loop.
const PLACEHOLDER_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="100%" height="100%" fill="#EEF1E8"/><text x="50%" y="50%" font-size="72" text-anchor="middle" dominant-baseline="middle">📍</text></svg>',
)}`;

const getBadge = (status) => {
  const map = {
    Reported: { bg: "#DBEAFE", color: "#1D4ED8", label: "Reported" },
    Acknowledged: { bg: "#FEF3C7", color: "#B45309", label: "Acknowledged" },
    "In Progress": { bg: "#FEF3C7", color: "#B45309", label: "In Progress" },
    Resolved: { bg: "#D1FAE5", color: "#065F46", label: "✓ Resolved" },
    Rejected: { bg: "#FEE2E2", color: "#B91C1C", label: "Rejected" },
  };
  return map[status] || { bg: "#F3F4F6", color: "#374151", label: status };
};

const IssueList = ({ filters }) => {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const { user } = useContext(AuthContext);
  const [upvotingIds, setUpvotingIds] = useState(new Set());
  const { notify, toastElement } = useToast();

  useEffect(() => {
    let cancelled = false; // FIX: ignore a slow response that arrives after the filters changed again
    const fetchIssues = async () => {
      setLoading(true);
      setError(null); // FIX: the old code never cleared an error, so it stayed on screen for good
      setPage(1);
      try {
        const response = await api.get("/issues", {
          params: { ...filters, page: 1, limit: PAGE_SIZE },
        });
        if (cancelled) return;
        setIssues(response.data);
        setHasMore(response.data.length === PAGE_SIZE);
      } catch (err) {
        if (!cancelled)
          setError(
            getErrorMessage(err, "Failed to fetch issues. Please try again."),
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchIssues();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  // NEW: the server now returns issues in pages, so offer "Load more"
  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const response = await api.get("/issues", {
        params: { ...filters, page: nextPage, limit: PAGE_SIZE },
      });
      setIssues((prev) => {
        const seen = new Set(prev.map((i) => i._id));
        return [...prev, ...response.data.filter((i) => !seen.has(i._id))];
      });
      setPage(nextPage);
      setHasMore(response.data.length === PAGE_SIZE);
    } catch (err) {
      notify(getErrorMessage(err, "Could not load more issues."), "error");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUpvote = async (issueId) => {
    if (upvotingIds.has(issueId)) return;
    setUpvotingIds((prev) => new Set(prev).add(issueId));
    try {
      const res = await api.post(`/issues/${issueId}/upvote`);
      setIssues((prev) =>
        prev.map((i) => {
          if (i._id !== issueId) return i;
          // keep the upvotes list in sync so the button can show whether YOU have upvoted
          const mine = String(user._id);
          const list = i.upvotes || [];
          const already = list.some((id) => String(id) === mine);
          return {
            ...i,
            upvotes: already
              ? list.filter((id) => String(id) !== mine)
              : [...list, user._id],
            upvoteCount: res.data.upvoteCount,
          };
        }),
      );
    } catch (err) {
      // FIX: failures used to be swallowed silently
      notify(getErrorMessage(err, "Failed to update your upvote."), "error");
    } finally {
      setUpvotingIds((prev) => {
        const s = new Set(prev);
        s.delete(issueId);
        return s;
      });
    }
  };

  if (loading)
    return (
      <div className="loading-state">
        <div className="loading-spinner"></div>
        Loading issues…
      </div>
    );

  if (error)
    return (
      <div className="empty-state" style={{ color: "var(--danger)" }}>
        <div style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>⚠️</div>
        {error}
      </div>
    );

  if (issues.length === 0)
    return (
      <div className="empty-state">
        <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>🌿</div>
        <p
          style={{
            fontWeight: 600,
            color: "var(--text-main)",
            marginBottom: "0.5rem",
          }}
        >
          No issues found
        </p>
        <p>
          Try adjusting your filters, or{" "}
          <Link
            to="/report"
            style={{ color: "var(--primary)", fontWeight: 600 }}
          >
            report a new issue
          </Link>
          .
        </p>
      </div>
    );

  return (
    <>
      <div className="issue-list">
        {issues.map((issue) => {
          const badge = getBadge(issue.status);
          const count = issue.upvoteCount || 0;
          const hasUpvoted = Boolean(
            user &&
            Array.isArray(issue.upvotes) &&
            issue.upvotes.some((id) => String(id) === String(user._id)),
          );
          return (
            <div key={issue._id} className="issue-card">
              {/* Image */}
              <div className="issue-card-image-wrap">
                <Link to={`/issue/${issue._id}`}>
                  <img
                    src={issue.imageUrl || PLACEHOLDER_IMAGE}
                    alt={issue.title}
                    className="issue-card-image"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = PLACEHOLDER_IMAGE;
                    }}
                  />
                </Link>
              </div>

              <div className="issue-card-content">
                {/* Status + Category */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    marginBottom: "0.75rem",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      background: badge.bg,
                      color: badge.color,
                      padding: "0.3rem 0.75rem",
                      borderRadius: "999px",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}
                  >
                    {badge.label}
                  </span>
                  {issue.category && (
                    <span
                      style={{
                        color: "var(--text-light)",
                        fontSize: "0.8rem",
                        fontWeight: 500,
                      }}
                    >
                      • {issue.category}
                    </span>
                  )}
                </div>

                {/* Title */}
                <h3
                  style={{
                    fontSize: "1.15rem",
                    fontWeight: 700,
                    margin: "0 0 0.5rem",
                    lineHeight: 1.3,
                  }}
                >
                  <Link
                    to={`/issue/${issue._id}`}
                    style={{
                      color: "var(--text-main)",
                      textDecoration: "none",
                    }}
                  >
                    {issue.title}
                  </Link>
                </h3>

                {/* Address */}
                {issue.address && (
                  <p
                    style={{
                      color: "var(--text-light)",
                      fontSize: "0.85rem",
                      margin: "0 0 0.75rem",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.3rem",
                    }}
                  >
                    📍 {issue.address}
                  </p>
                )}

                {/* Footer: upvotes + action */}
                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: "1rem",
                    borderTop: "1px solid var(--border-light)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{
                      color: "var(--text-muted)",
                      fontSize: "0.9rem",
                      fontWeight: 600,
                    }}
                  >
                    ▲ {count} {count === 1 ? "upvote" : "upvotes"}
                  </span>
                  {user ? (
                    <button
                      className={`btn ${hasUpvoted ? "btn-primary" : "btn-secondary"}`}
                      style={{
                        padding: "0.4rem 1rem",
                        fontSize: "0.85rem",
                        borderRadius: "10px",
                      }}
                      disabled={upvotingIds.has(issue._id)}
                      aria-pressed={hasUpvoted}
                      onClick={() => handleUpvote(issue._id)}
                    >
                      {upvotingIds.has(issue._id)
                        ? "…"
                        : hasUpvoted
                          ? "✓ Upvoted"
                          : "▲ Upvote"}
                    </button>
                  ) : (
                    <Link
                      to="/login"
                      style={{ fontSize: "0.85rem", color: "var(--primary)" }}
                    >
                      Login to upvote
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ textAlign: "center", margin: "2rem 0 1rem" }}>
        {hasMore ? (
          <button
            className="btn btn-secondary"
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? "⏳ Loading…" : "Load more issues"}
          </button>
        ) : (
          <p
            style={{
              color: "var(--text-light)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            Showing all {issues.length}{" "}
            {issues.length === 1 ? "issue" : "issues"}
          </p>
        )}
      </div>

      {toastElement}
    </>
  );
};

export default IssueList;
