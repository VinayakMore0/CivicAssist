import React, { useState } from "react";
import api, { getErrorMessage } from "../services/api";
import { resizeImageToJpeg } from "../utils/resizeImage";

const SEVERITY_COLORS = { Low: "#065F46", Medium: "#B45309", High: "#9A3412" };
const CONFIDENCE_LABEL = {
  low: "low confidence",
  medium: "medium confidence",
  high: "high confidence",
};

const chip = (background, color) => ({
  background,
  color,
  padding: "0.2rem 0.7rem",
  borderRadius: "999px",
  fontSize: "0.78rem",
  fontWeight: 700,
});

// Shown under the photo preview in the report form.
//   file    - the photo the user picked
//   onApply - called with { title, description, category, severity } when the user accepts
//   hasText - true when the form already has a title or description (the user is warned they are replaced)
const PhotoTriage = ({ file, onApply, disabled, hasText }) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleSuggest = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const small = await resizeImageToJpeg(file); // fast upload, and less of the free quota used
      const formData = new FormData();
      formData.append("image", small, "photo.jpg");
      const res = await api.post("/triage/photo", formData, { timeout: 60000 });
      setResult(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Could not analyse the photo."));
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    onApply(result);
    setResult(null);
  };

  return (
    <div
      style={{
        marginTop: "0.75rem",
        background: "#FFF9F2",
        border: "1px solid #F6D7BC",
        borderRadius: "12px",
        padding: "1rem 1.25rem",
      }}
    >
      {!result && (
        <>
          <button
            type="button"
            className="btn btn-ai"
            onClick={handleSuggest}
            disabled={disabled || loading}
            style={{ fontSize: "0.9rem", padding: "0.6rem 1.1rem" }}
          >
            {loading
              ? "⏳ Looking at your photo…"
              : "✨ Suggest title, category & description from this photo"}
          </button>
          <p
            style={{
              margin: "0.6rem 0 0",
              fontSize: "0.78rem",
              color: "#7A3C1E",
            }}
          >
            Optional. The photo is sent to Google&apos;s Gemini AI. On the free
            tier, Google may use inputs to improve its products, so avoid photos
            that show faces or number plates.
          </p>
        </>
      )}

      {error && (
        <p
          role="alert"
          style={{
            margin: "0.6rem 0 0",
            color: "var(--danger)",
            fontSize: "0.88rem",
            fontWeight: 600,
          }}
        >
          {error}
        </p>
      )}

      {result && !result.isCivicIssue && (
        <div>
          <p
            style={{ margin: "0 0 0.75rem", fontWeight: 600, color: "#7A3C1E" }}
          >
            🤔 This photo doesn&apos;t look like a civic issue, so there is
            nothing to suggest. You can still fill in the form yourself.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setResult(null)}
          >
            OK
          </button>
        </div>
      )}

      {result && result.isCivicIssue && (
        <div>
          <p
            style={{ margin: "0 0 0.6rem", fontWeight: 700, color: "#7A3C1E" }}
          >
            ✨ AI suggestion (please check it before submitting)
          </p>
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              marginBottom: "0.75rem",
            }}
          >
            <span style={chip("#DBEAFE", "#1D4ED8")}>{result.category}</span>
            <span
              style={chip(
                "#FEF3C7",
                SEVERITY_COLORS[result.severity] || "#B45309",
              )}
            >
              Severity: {result.severity}
            </span>
            <span style={chip("#F3F4F6", "#4B5563")}>
              {CONFIDENCE_LABEL[result.confidence]}
            </span>
          </div>
          <p
            style={{
              margin: "0 0 0.25rem",
              fontWeight: 700,
              color: "var(--text-main)",
            }}
          >
            {result.title}
          </p>
          <p
            style={{
              margin: "0 0 0.9rem",
              color: "var(--text-muted)",
              lineHeight: 1.6,
            }}
          >
            {result.description}
          </p>
          {hasText && (
            <p
              style={{
                margin: "0 0 0.75rem",
                fontSize: "0.82rem",
                color: "#B45309",
                fontWeight: 600,
              }}
            >
              ⚠️ Using this replaces the title and description you already
              typed.
            </p>
          )}
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleApply}
              disabled={disabled}
            >
              Use these suggestions
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setResult(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhotoTriage;
