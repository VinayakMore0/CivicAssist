import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";

const STATUS_COLORS = {
  Reported: "#1D4ED8",
  Acknowledged: "#B45309",
  "In Progress": "#D97706",
  Resolved: "#065F46",
  Rejected: "#B91C1C",
};
const PRIORITY_COLORS = {
  Critical: "#B91C1C",
  High: "#9A3412",
  Medium: "#B45309",
  Low: "#065F46",
};
const REPORTED_COLOR = "#1D4ED8";
const RESOLVED_COLOR = "#065F46";

const cardStyle = {
  background: "var(--card-bg)",
  borderRadius: "16px",
  padding: "1.5rem",
  border: "1px solid var(--border-light)",
};

const formatDuration = (hours) => {
  if (hours === null || hours === undefined) return "—";
  return hours < 48 ? `${hours} h` : `${(hours / 24).toFixed(1)} days`;
};

const StatCard = ({ label, value, hint, color }) => (
  <div style={{ ...cardStyle, textAlign: "center" }}>
    <div
      style={{
        fontSize: "2rem",
        fontWeight: 800,
        color: color || "var(--text-main)",
      }}
    >
      {value}
    </div>
    <div
      style={{
        fontSize: "0.85rem",
        fontWeight: 700,
        color: "var(--text-muted)",
      }}
    >
      {label}
    </div>
    {hint && (
      <div
        style={{
          fontSize: "0.75rem",
          color: "var(--text-light)",
          marginTop: "0.25rem",
        }}
      >
        {hint}
      </div>
    )}
  </div>
);

// Horizontal bars: items = [{ label, value, note? }]
const BarList = ({ items, colors = {}, format = (v) => v }) => {
  if (!items.length)
    return (
      <p style={{ color: "var(--text-muted)", margin: 0 }}>No data yet.</p>
    );
  const max = Math.max(1, ...items.map((i) => i.value || 0));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
      {items.map((item) => (
        <div key={item.label}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: "0.85rem",
              marginBottom: "0.25rem",
            }}
          >
            <span style={{ fontWeight: 600 }}>{item.label}</span>
            <span style={{ color: "var(--text-muted)" }}>
              {format(item.value)}
              {item.note ? ` · ${item.note}` : ""}
            </span>
          </div>
          <div
            style={{
              background: "var(--bg-color)",
              borderRadius: "999px",
              height: "10px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${((item.value || 0) / max) * 100}%`,
                height: "100%",
                background: colors[item.label] || "var(--primary)",
                borderRadius: "999px",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

// Grouped bars for the last weeks: reported vs resolved
const WeeklyChart = ({ weekly }) => {
  const width = 560;
  const height = 230;
  const left = 30;
  const top = 12;
  const bottom = 40;
  const plotW = width - left - 8;
  const plotH = height - top - bottom;
  const max = Math.max(1, ...weekly.flatMap((w) => [w.reported, w.resolved]));
  const groupW = plotW / weekly.length;
  const barW = Math.min(20, groupW / 2 - 4);
  const label = (weekStart) =>
    new Date(`${weekStart}T00:00:00Z`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const summary = weekly
    .map(
      (w) =>
        `week of ${label(w.weekStart)}: ${w.reported} reported, ${w.resolved} resolved`,
    )
    .join("; ");

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Issues reported and resolved per week. ${summary}`}
        style={{ width: "100%", height: "auto", color: "var(--text-muted)" }}
      >
        {[0, 0.5, 1].map((t) => {
          const y = top + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={left}
                x2={width - 8}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.2"
              />
              <text
                x={left - 6}
                y={y + 4}
                fontSize="11"
                textAnchor="end"
                fill="currentColor"
              >
                {Math.round(max * t)}
              </text>
            </g>
          );
        })}
        {weekly.map((w, i) => {
          const center = left + i * groupW + groupW / 2;
          const hReported = (w.reported / max) * plotH;
          const hResolved = (w.resolved / max) * plotH;
          return (
            <g key={w.weekStart}>
              <rect
                x={center - barW - 2}
                y={top + plotH - hReported}
                width={barW}
                height={hReported}
                fill={REPORTED_COLOR}
                rx="3"
              >
                <title>{`${label(w.weekStart)}: ${w.reported} reported`}</title>
              </rect>
              <rect
                x={center + 2}
                y={top + plotH - hResolved}
                width={barW}
                height={hResolved}
                fill={RESOLVED_COLOR}
                rx="3"
              >
                <title>{`${label(w.weekStart)}: ${w.resolved} resolved`}</title>
              </rect>
              <text
                x={center}
                y={height - 20}
                fontSize="11"
                textAnchor="middle"
                fill="currentColor"
              >
                {label(w.weekStart)}
              </text>
            </g>
          );
        })}
      </svg>
      <div
        style={{
          display: "flex",
          gap: "1.25rem",
          fontSize: "0.8rem",
          color: "var(--text-muted)",
          justifyContent: "center",
        }}
      >
        <span>
          <span
            style={{
              display: "inline-block",
              width: 10,
              height: 10,
              background: REPORTED_COLOR,
              borderRadius: 2,
              marginRight: 6,
            }}
          />
          Reported
        </span>
        <span>
          <span
            style={{
              display: "inline-block",
              width: 10,
              height: 10,
              background: RESOLVED_COLOR,
              borderRadius: 2,
              marginRight: 6,
            }}
          />
          Resolved
        </span>
        <span>(weeks start on Monday)</span>
      </div>
    </div>
  );
};

const IssueMiniList = ({ issues, empty }) => {
  if (!issues.length)
    return <p style={{ color: "var(--text-muted)", margin: 0 }}>{empty}</p>;
  return (
    <ul
      style={{
        listStyle: "none",
        margin: 0,
        padding: 0,
        display: "flex",
        flexDirection: "column",
        gap: "0.6rem",
      }}
    >
      {issues.map((issue) => {
        const ageDays = Math.floor(
          (Date.now() - new Date(issue.createdAt).getTime()) / 86400000,
        );
        return (
          <li
            key={issue._id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "0.75rem",
              padding: "0.7rem 0.9rem",
              background: "var(--bg-color)",
              borderRadius: "10px",
              border: "1px solid var(--border-light)",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <Link
                to={`/issue/${issue._id}`}
                style={{
                  fontWeight: 700,
                  color: "var(--text-main)",
                  fontSize: "0.9rem",
                }}
              >
                {issue.title}
              </Link>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {issue.category} · {issue.status} ·{" "}
                <span
                  style={{
                    color: PRIORITY_COLORS[issue.priority] || "inherit",
                    fontWeight: 700,
                  }}
                >
                  {issue.priority}
                </span>
              </div>
            </div>
            <div
              style={{
                textAlign: "right",
                fontSize: "0.78rem",
                color: "var(--text-muted)",
                whiteSpace: "nowrap",
              }}
            >
              <div>▲ {issue.upvoteCount || 0}</div>
              <div>
                {ageDays} {ageDays === 1 ? "day" : "days"} old
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

const InsightsPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/analytics/overview");
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load insights."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data)
    return (
      <div className="loading-state">
        <div className="loading-spinner"></div>Loading insights…
      </div>
    );
  if (error) {
    return (
      <div className="empty-state" style={{ color: "var(--danger)" }}>
        <div style={{ fontSize: "2.5rem" }}>⚠️</div>
        {error}
        <div style={{ marginTop: "1rem" }}>
          <button className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const {
    totals,
    byStatus,
    byCategory,
    openByPriority,
    weekly,
    resolution,
    topUpvoted,
    oldestOpen,
  } = data;

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "2rem",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              margin: "0 0 0.5rem",
            }}
          >
            📈 Insights
          </h1>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "1.05rem",
              margin: 0,
            }}
          >
            How the city is doing at fixing reported issues.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            className="btn btn-secondary"
            onClick={load}
            disabled={loading}
          >
            {loading ? "⏳ Refreshing…" : "↻ Refresh"}
          </button>
          <Link to="/admin" className="btn btn-secondary">
            🛡 Admin Dashboard
          </Link>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: "1rem",
          marginBottom: "2rem",
        }}
      >
        <StatCard label="Total reports" value={totals.total} />
        <StatCard
          label="Open"
          value={totals.open}
          color="#B45309"
          hint="Reported, acknowledged or in progress"
        />
        <StatCard label="Resolved" value={totals.resolved} color="#065F46" />
        <StatCard
          label="Resolution rate"
          value={`${totals.resolutionRate}%`}
          color="#065F46"
          hint="Resolved ÷ all non-rejected reports"
        />
        <StatCard
          label="Avg. time to resolve"
          value={formatDuration(resolution.averageHours)}
          hint="From report to resolution"
        />
      </div>

      <div style={{ ...cardStyle, marginBottom: "2rem" }}>
        <h3 style={{ marginTop: 0 }}>Last 8 weeks: reported vs resolved</h3>
        <WeeklyChart weekly={weekly} />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "2rem",
          marginBottom: "2rem",
        }}
      >
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>By status</h3>
          <BarList
            items={byStatus.map((s) => ({ label: s.label, value: s.count }))}
            colors={STATUS_COLORS}
          />
        </div>
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>By category</h3>
          <BarList
            items={byCategory.map((c) => ({ label: c.label, value: c.count }))}
          />
        </div>
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>Open issues by priority</h3>
          <BarList
            items={openByPriority.map((p) => ({
              label: p.label,
              value: p.count,
            }))}
            colors={PRIORITY_COLORS}
          />
        </div>
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>Average time to resolve, by category</h3>
          <BarList
            items={resolution.byCategory.map((c) => ({
              label: c.label,
              value: c.averageHours || 0,
              note: `${c.count} resolved`,
            }))}
            format={formatDuration}
          />
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "2rem",
        }}
      >
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>🔥 Most upvoted open issues</h3>
          <IssueMiniList issues={topUpvoted} empty="No open issues." />
        </div>
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>⏳ Longest-waiting open issues</h3>
          <IssueMiniList issues={oldestOpen} empty="No open issues." />
        </div>
      </div>
    </div>
  );
};

export default InsightsPage;
