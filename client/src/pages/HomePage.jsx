import React, { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import IssueList from "../components/IssueList";
import IssueMap from "../components/IssueMap";

const CATEGORIES = [
  "",
  "Pothole",
  "Streetlight",
  "Garbage",
  "Water Leakage",
  "Other",
];
// FIX: 'Rejected' is a real status (admins can set it), but it was missing from this filter
const STATUSES = [
  "",
  "Reported",
  "Acknowledged",
  "In Progress",
  "Resolved",
  "Rejected",
];

const HomePage = () => {
  // FIX: the filters and the list/map choice now live in the URL (?category=Pothole&status=Reported&view=map).
  // Before, they were lost on refresh, did not work with the back button, and could not be shared.
  const [searchParams, setSearchParams] = useSearchParams();

  // Ignore unknown values typed into the URL (the server rejects them with a 400)
  const rawCategory = searchParams.get("category") || "";
  const rawStatus = searchParams.get("status") || "";
  const category = CATEGORIES.includes(rawCategory) ? rawCategory : "";
  const status = STATUSES.includes(rawStatus) ? rawStatus : "";
  const view = searchParams.get("view") === "map" ? "map" : "list";

  // Same object until a value really changes, so IssueList/IssueMap do not refetch on every render
  const filters = useMemo(() => ({ category, status }), [category, status]);

  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    setSearchParams(next, { replace: true });
  };

  const handleFilterChange = (e) =>
    updateParams({ [e.target.name]: e.target.value });
  const setView = (nextView) =>
    updateParams({ view: nextView === "map" ? "map" : "" });

  return (
    <div>
      {/* Hero Banner */}
      <div
        style={{
          background:
            "linear-gradient(135deg, #EEF1E8 0%, #F8F7F4 60%, #FEF4EC 100%)",
          borderRadius: "20px",
          padding: "clamp(1.5rem, 5vw, 3.5rem)", // FIX: was a fixed 3.5rem 3rem, far too big on phones
          marginBottom: "3rem",
          border: "1px solid var(--border-light)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "-20px",
            right: "3rem",
            fontSize: "8rem",
            opacity: 0.06,
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          🌿
        </div>
        <div style={{ maxWidth: "600px" }}>
          <span
            style={{
              display: "inline-block",
              background: "#EEF1E8",
              color: "var(--primary)",
              padding: "0.35rem 1rem",
              borderRadius: "999px",
              fontSize: "0.85rem",
              fontWeight: 700,
              marginBottom: "1rem",
              border: "1px solid #D3DDC1",
            }}
          >
            🏙️ Community Issue Tracker
          </span>
          <h1
            style={{
              fontSize: "clamp(2rem, 4vw, 3rem)",
              fontWeight: 800,
              margin: "0 0 1rem",
              lineHeight: 1.15,
              color: "var(--text-main)",
            }}
          >
            Report civic issues,
            <br />
            <span style={{ color: "var(--primary)" }}>drive real change.</span>
          </h1>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "1.15rem",
              marginBottom: "2rem",
              lineHeight: 1.6,
            }}
          >
            Document potholes, broken lights, waste, and more — and track their
            resolution in real time.
          </p>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <Link
              to="/report"
              className="btn btn-primary"
              style={{
                padding: "0.85rem 2rem",
                fontSize: "1.05rem",
                borderRadius: "12px",
              }}
            >
              + Report an Issue
            </Link>
            <button
              onClick={() => setView(view === "map" ? "list" : "map")}
              className="btn btn-secondary"
              style={{
                padding: "0.85rem 2rem",
                fontSize: "1.05rem",
                borderRadius: "12px",
              }}
            >
              {view === "map" ? "⊞ Grid View" : "📍 Map View"}
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "2rem",
          flexWrap: "wrap",
          gap: "1rem",
          background: "var(--card-bg)",
          padding: "1.25rem 1.75rem",
          borderRadius: "14px",
          border: "1px solid var(--border-light)",
          boxShadow: "0 2px 4px rgba(31,41,55,0.04)",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "1rem",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span
            style={{
              fontWeight: 700,
              color: "var(--text-main)",
              fontSize: "0.95rem",
            }}
          >
            🔍 Filter
          </span>
          <select
            name="category"
            aria-label="Filter by category"
            value={category}
            onChange={handleFilterChange}
            style={{
              width: "auto",
              padding: "0.6rem 1rem",
              borderRadius: "10px",
            }}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c || "All Categories"}
              </option>
            ))}
          </select>
          <select
            name="status"
            aria-label="Filter by status"
            value={status}
            onChange={handleFilterChange}
            style={{
              width: "auto",
              padding: "0.6rem 1rem",
              borderRadius: "10px",
            }}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s || "All Statuses"}
              </option>
            ))}
          </select>
          {(category || status) && (
            <button
              onClick={() => updateParams({ category: "", status: "" })}
              className="btn btn-secondary"
              style={{ padding: "0.6rem 1rem", fontSize: "0.85rem" }}
            >
              ✕ Clear
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            onClick={() => setView("list")}
            className={`btn ${view === "list" ? "btn-primary" : "btn-secondary"}`}
            style={{ padding: "0.6rem 1rem", fontSize: "0.85rem" }}
          >
            ⊞ Grid
          </button>
          <button
            onClick={() => setView("map")}
            className={`btn ${view === "map" ? "btn-primary" : "btn-secondary"}`}
            style={{ padding: "0.6rem 1rem", fontSize: "0.85rem" }}
          >
            📍 Map
          </button>
        </div>
      </div>

      {view === "list" ? (
        <IssueList filters={filters} />
      ) : (
        <IssueMap filters={filters} />
      )}
    </div>
  );
};

export default HomePage;
