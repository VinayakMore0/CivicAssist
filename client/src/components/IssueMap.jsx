import React, { useState, useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import "../utils/leafletIcons"; // FIX: marker icons from the bundle

// The server returns issues in pages of at most 200, so ask for every page (the map needs all pins)
const PAGE_SIZE = 200;
const fetchAllIssues = async (filters) => {
  const all = [];
  for (let page = 1; page <= 10; page += 1) {
    const res = await api.get("/issues", {
      params: { ...filters, page, limit: PAGE_SIZE },
    });
    all.push(...res.data);
    if (res.data.length < PAGE_SIZE) break;
  }
  return all;
};

// Real coordinates only: two finite numbers inside range, and not the (0, 0) "null island" left by older bugs
const hasValidPin = (issue) => {
  const c = issue.location && issue.location.coordinates;
  return (
    Array.isArray(c) &&
    c.length === 2 &&
    c.every(Number.isFinite) &&
    Math.abs(c[0]) <= 180 &&
    Math.abs(c[1]) <= 90 &&
    !(c[0] === 0 && c[1] === 0)
  );
};

// NEW: zoom the map to the markers (it used to stay zoomed out on all of India)
const FitBounds = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
  }, [points, map]);
  return null;
};

const IssueMap = ({ filters }) => {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const all = await fetchAllIssues(filters);
        if (!cancelled) setIssues(all);
      } catch (err) {
        // FIX: used to fail silently, leaving an empty map with no explanation
        if (!cancelled)
          setError(getErrorMessage(err, "Could not load the map data."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const pinned = useMemo(() => issues.filter(hasValidPin), [issues]);
  const points = useMemo(
    () =>
      pinned.map((i) => [i.location.coordinates[1], i.location.coordinates[0]]),
    [pinned],
  );

  const banner = loading
    ? "⏳ Loading issues…"
    : error
      ? `⚠️ ${error}`
      : pinned.length === 0
        ? "No issues with a map location match these filters."
        : `${pinned.length} ${pinned.length === 1 ? "issue" : "issues"} on the map${issues.length > pinned.length ? ` (${issues.length - pinned.length} without a location are not shown)` : ""}`;

  return (
    <div>
      <p
        role="status"
        style={{
          margin: "0 0 0.75rem",
          fontSize: "0.9rem",
          fontWeight: 600,
          color: error ? "var(--danger)" : "var(--text-muted)",
        }}
      >
        {banner}
      </p>
      <MapContainer
        center={[20.5937, 78.9629]}
        zoom={5}
        scrollWheelZoom={false} // the page scrolls normally; use the +/- buttons or double-click to zoom
        style={{
          height: "min(600px, 70vh)",
          width: "100%",
          borderRadius: "14px",
        }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <FitBounds points={points} />
        {pinned.map((issue) => (
          <Marker
            key={issue._id}
            position={[
              issue.location.coordinates[1],
              issue.location.coordinates[0],
            ]}
          >
            <Popup>
              <h4 style={{ margin: "0 0 0.25rem" }}>{issue.title}</h4>
              <p style={{ margin: "0 0 0.25rem" }}>
                {issue.category} · {issue.status}
              </p>
              {issue.address && (
                <p style={{ margin: "0 0 0.5rem", fontSize: "0.85rem" }}>
                  {issue.address}
                </p>
              )}
              <Link to={`/issue/${issue._id}`}>View Details</Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};

export default IssueMap;
