import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../hooks/useToast";

const LEVELS = ["Low", "Medium", "High", "Critical"];
const LEVEL_RANK = { Low: 1, Medium: 2, High: 3, Critical: 4 };
const LEVEL_COLORS = {
  Low: "#065F46",
  Medium: "#B45309",
  High: "#9A3412",
  Critical: "#B91C1C",
};
const LEVEL_BG = {
  Low: "#D1FAE5",
  Medium: "#FEF3C7",
  High: "#FFEDD5",
  Critical: "#FEE2E2",
};

const STATUS_COLORS = {
  Reported: { bg: "#DBEAFE", color: "#1D4ED8" },
  Acknowledged: { bg: "#FEF3C7", color: "#B45309" },
  "In Progress": { bg: "#FEF3C7", color: "#B45309" },
  Resolved: { bg: "#D1FAE5", color: "#065F46" },
  Rejected: { bg: "#FEE2E2", color: "#B91C1C" },
};

const SORTERS = {
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  oldest: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
  priority: (a, b) =>
    (LEVEL_RANK[b.priority] || 0) - (LEVEL_RANK[a.priority] || 0) ||
    new Date(b.createdAt) - new Date(a.createdAt),
  upvotes: (a, b) => (b.upvoteCount || 0) - (a.upvoteCount || 0),
};

// FIX: the issues list is now paginated by the server (max 200 per page), so the dashboard
// must ask for every page, otherwise its totals would only cover the newest issues.
const PAGE_SIZE = 200;
const fetchAllIssues = async () => {
  const all = [];
  for (let page = 1; page <= 10; page += 1) {
    const res = await api.get("/issues", {
      params: { page, limit: PAGE_SIZE },
    });
    all.push(...res.data);
    if (res.data.length < PAGE_SIZE) break;
  }
  return all;
};

const AdminDashboard = () => {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // '' | 'Reported' | 'Active' | 'Resolved' | 'Rejected'
  const [sortBy, setSortBy] = useState("newest");
  const [updatingId, setUpdatingId] = useState(null);

  // Resolve dialog (replaces window.prompt)
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveText, setResolveText] = useState("");

  const { notify, toastElement } = useToast();

  useEffect(() => {
    const load = async () => {
      try {
        setIssues(await fetchAllIssues());
      } catch (err) {
        setError(getErrorMessage(err, "Failed to fetch issues"));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Close the dialog with the Escape key
  useEffect(() => {
    if (!resolveTarget) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setResolveTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolveTarget]);

  const visibleIssues = useMemo(() => {
    const term = search.trim().toLowerCase();
    return issues
      .filter((i) => {
        if (
          term &&
          !(
            i.title.toLowerCase().includes(term) ||
            i.category?.toLowerCase().includes(term)
          )
        )
          return false;
        if (!statusFilter) return true;
        if (statusFilter === "Active")
          return i.status === "Acknowledged" || i.status === "In Progress";
        return i.status === statusFilter;
      })
      .sort(SORTERS[sortBy]);
  }, [issues, search, statusFilter, sortBy]);

  const applyStatus = async (issueId, status, resolutionSummary) => {
    setUpdatingId(issueId);
    try {
      const body = { status };
      if (resolutionSummary) body.resolutionSummary = resolutionSummary;
      const res = await api.patch(`/issues/${issueId}/status`, body);
      // Merge only the fields that changed (the response does not include the reporter details)
      setIssues((prev) =>
        prev.map((i) =>
          i._id === issueId
            ? {
                ...i,
                status: res.data.status,
                resolvedAt: res.data.resolvedAt,
                resolutionSummary: res.data.resolutionSummary,
              }
            : i,
        ),
      );
      notify(`Status changed to "${status}".`);
    } catch (err) {
      notify(getErrorMessage(err, "Failed to update status."), "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = (issueId, newStatus) => {
    if (newStatus === "Resolved") {
      setResolveTarget(issueId);
      setResolveText("");
      return;
    }
    applyStatus(issueId, newStatus);
  };

  const confirmResolve = async () => {
    const issueId = resolveTarget;
    const summary = resolveText.trim();
    setResolveTarget(null);
    await applyStatus(issueId, "Resolved", summary);
  };

  const handlePrioritySeverityChange = async (issueId, field, value) => {
    setUpdatingId(issueId);
    try {
      await api.patch(`/issues/${issueId}/priority-severity`, {
        [field]: value,
      });
      setIssues((prev) =>
        prev.map((i) => (i._id === issueId ? { ...i, [field]: value } : i)),
      );
      notify(
        `${field === "priority" ? "Priority" : "Severity"} set to "${value}".`,
      );
    } catch (err) {
      notify(getErrorMessage(err, `Failed to update ${field}.`), "error");
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading)
    return (
      <div className="loading-state">
        <div className="loading-spinner"></div>Loading dashboard…
      </div>
    );
  if (error)
    return (
      <div className="empty-state" style={{ color: "var(--danger)" }}>
        {error}
      </div>
    );

  // Summary counts
  const counts = issues.reduce((acc, i) => {
    acc[i.status] = (acc[i.status] || 0) + 1;
    return acc;
  }, {});

  const summaryCards = [
    {
      label: "Total",
      value: issues.length,
      filter: "",
      bg: "#F3F4F6",
      color: "var(--text-main)",
    },
    {
      label: "Reported",
      value: counts["Reported"] || 0,
      filter: "Reported",
      bg: "#DBEAFE",
      color: "#1D4ED8",
    },
    {
      label: "In Progress",
      value: (counts["In Progress"] || 0) + (counts["Acknowledged"] || 0),
      filter: "Active",
      bg: "#FEF3C7",
      color: "#B45309",
    },
    {
      label: "Resolved",
      value: counts["Resolved"] || 0,
      filter: "Resolved",
      bg: "#D1FAE5",
      color: "#065F46",
    },
    {
      label: "Rejected",
      value: counts["Rejected"] || 0,
      filter: "Rejected",
      bg: "#FEE2E2",
      color: "#B91C1C",
    },
  ];

  const headers = [
    "Title",
    "Category",
    "Date Reported",
    "Upvotes",
    "Status",
    "Priority",
    "Severity",
  ];

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "2.5rem" }}>
        <h1
          style={{
            fontSize: "2.25rem",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            marginBottom: "0.5rem",
          }}
        >
          🛡 Admin Dashboard
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: "1.05rem" }}>
          Manage and resolve all reported civic issues.
        </p>
      </div>

      {/* Summary Stats (NEW: click a card to filter the table) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "1rem",
          marginBottom: "2rem",
        }}
      >
        {summaryCards.map((s) => {
          const selected = statusFilter === s.filter;
          return (
            <button
              key={s.label}
              type="button"
              onClick={() => setStatusFilter(s.filter)}
              aria-pressed={selected}
              style={{
                background: s.bg,
                borderRadius: "14px",
                padding: "1.25rem",
                textAlign: "center",
                border: "none",
                cursor: "pointer",
                outline: selected ? `3px solid ${s.color}` : "none",
                outlineOffset: "2px",
              }}
            >
              <div
                style={{ fontSize: "2rem", fontWeight: 800, color: s.color }}
              >
                {s.value}
              </div>
              <div
                style={{
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  color: s.color,
                  opacity: 0.8,
                }}
              >
                {s.label}
              </div>
            </button>
          );
        })}
      </div>

      {/* Search + sort */}
      <div
        style={{
          marginBottom: "1.5rem",
          display: "flex",
          gap: "1rem",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          type="text"
          placeholder="🔍  Search by title or category…"
          aria-label="Search issues"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: "400px" }}
        />
        <select
          aria-label="Sort issues"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          style={{
            width: "auto",
            padding: "0.6rem 1rem",
            borderRadius: "10px",
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="priority">Highest priority first</option>
          <option value="upvotes">Most upvoted</option>
        </select>
      </div>

      {/* Table */}
      <div
        style={{
          background: "var(--card-bg)",
          borderRadius: "16px",
          border: "1px solid var(--border-light)",
          overflow: "hidden",
          boxShadow: "0 4px 6px rgba(31,41,55,0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  background: "#F9FAFB",
                  borderBottom: "2px solid var(--border-light)",
                }}
              >
                {headers.map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: "1rem 1.25rem",
                      color: "var(--text-muted)",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleIssues.length === 0 ? (
                <tr>
                  <td
                    colSpan={headers.length}
                    style={{
                      textAlign: "center",
                      padding: "3rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    No issues found.
                  </td>
                </tr>
              ) : (
                visibleIssues.map((issue, idx) => {
                  const sb = STATUS_COLORS[issue.status] || {
                    bg: "#F3F4F6",
                    color: "#374151",
                  };
                  const rowBg = idx % 2 === 0 ? "var(--card-bg)" : "#FAFAF9";
                  const busy = updatingId === issue._id;
                  return (
                    <tr
                      key={issue._id}
                      style={{
                        borderBottom: "1px solid var(--border-light)",
                        background: rowBg,
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "#F0F2EC";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = rowBg;
                      }}
                    >
                      <td
                        style={{
                          padding: "1rem 1.25rem",
                          borderLeft:
                            issue.priority === "Critical"
                              ? "4px solid #B91C1C"
                              : "4px solid transparent",
                        }}
                      >
                        {/* FIX: Link instead of <a href>, so opening an issue does not reload the whole app */}
                        <Link
                          to={`/issue/${issue._id}`}
                          style={{
                            fontWeight: 700,
                            color: "var(--text-main)",
                            textDecoration: "none",
                            fontSize: "0.95rem",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = "var(--primary)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = "var(--text-main)";
                          }}
                        >
                          {issue.title}
                        </Link>
                      </td>
                      <td
                        style={{
                          padding: "1rem 1.25rem",
                          color: "var(--text-muted)",
                          fontSize: "0.9rem",
                        }}
                      >
                        {issue.category || "—"}
                      </td>
                      <td
                        style={{
                          padding: "1rem 1.25rem",
                          color: "var(--text-muted)",
                          fontSize: "0.9rem",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {new Date(issue.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td
                        style={{
                          padding: "1rem 1.25rem",
                          color: "var(--text-muted)",
                          fontSize: "0.9rem",
                        }}
                      >
                        ▲ {issue.upvoteCount || 0}
                      </td>
                      <td style={{ padding: "1rem 1.25rem" }}>
                        <select
                          aria-label={`Status of ${issue.title}`}
                          value={issue.status}
                          disabled={busy}
                          onChange={(e) =>
                            handleStatusChange(issue._id, e.target.value)
                          }
                          style={{
                            width: "auto",
                            padding: "0.4rem 0.75rem",
                            borderRadius: "10px",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                            background: sb.bg,
                            color: sb.color,
                            border: `1px solid ${sb.color}40`,
                            cursor: busy ? "wait" : "pointer",
                          }}
                        >
                          {[
                            "Reported",
                            "Acknowledged",
                            "In Progress",
                            "Resolved",
                            "Rejected",
                          ].map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: "1rem 1.25rem" }}>
                        <select
                          aria-label={`Priority of ${issue.title}`}
                          value={issue.priority || "Medium"}
                          disabled={busy}
                          onChange={(e) =>
                            handlePrioritySeverityChange(
                              issue._id,
                              "priority",
                              e.target.value,
                            )
                          }
                          style={{
                            width: "auto",
                            padding: "0.4rem 0.75rem",
                            borderRadius: "10px",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                            background: LEVEL_BG[issue.priority] || "#F3F4F6",
                            color: LEVEL_COLORS[issue.priority] || "#374151",
                            border: "none",
                            cursor: busy ? "wait" : "pointer",
                          }}
                        >
                          {LEVELS.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: "1rem 1.25rem" }}>
                        <select
                          aria-label={`Severity of ${issue.title}`}
                          value={issue.severity || "Medium"}
                          disabled={busy}
                          onChange={(e) =>
                            handlePrioritySeverityChange(
                              issue._id,
                              "severity",
                              e.target.value,
                            )
                          }
                          style={{
                            width: "auto",
                            padding: "0.4rem 0.75rem",
                            borderRadius: "10px",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                            background: LEVEL_BG[issue.severity] || "#F3F4F6",
                            color: LEVEL_COLORS[issue.severity] || "#374151",
                            border: "none",
                            cursor: busy ? "wait" : "pointer",
                          }}
                        >
                          {LEVELS.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p
        style={{
          marginTop: "1rem",
          color: "var(--text-light)",
          fontSize: "0.85rem",
          textAlign: "right",
        }}
      >
        Showing {visibleIssues.length} of {issues.length} issues
      </p>

      {/* Resolve dialog (replaces window.prompt) */}
      {resolveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mark issue as resolved"
          onClick={() => setResolveTarget(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 3000,
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--card-bg)",
              borderRadius: "16px",
              padding: "1.75rem",
              width: "100%",
              maxWidth: "480px",
              boxShadow: "0 16px 40px rgba(0,0,0,0.25)",
            }}
          >
            <h3 style={{ margin: "0 0 0.5rem" }}>✅ Mark as resolved</h3>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: "0 0 1rem",
              }}
            >
              Add a short summary of what was done. It is shown to citizens on
              the issue page (optional).
            </p>
            <textarea
              autoFocus
              rows={4}
              maxLength={1000}
              value={resolveText}
              onChange={(e) => setResolveText(e.target.value)}
              placeholder="e.g., Pothole filled and road resurfaced on 12 March."
              style={{
                width: "100%",
                resize: "vertical",
                marginBottom: "1rem",
              }}
            />
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                justifyContent: "flex-end",
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setResolveTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={confirmResolve}
              >
                Mark resolved
              </button>
            </div>
          </div>
        </div>
      )}

      {toastElement}
    </div>
  );
};

export default AdminDashboard;
