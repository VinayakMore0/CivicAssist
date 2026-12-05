import React, { useState, useEffect, useRef, useContext } from "react";
import { MapContainer, TileLayer, Marker, ZoomControl } from "react-leaflet";
import { useParams, Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { AuthContext } from "../contexts/AuthContext";
import { useToast } from "../hooks/useToast";
import "../utils/leafletIcons"; // FIX: marker icon from the bundle instead of unpkg-in-render

// These match the limits enforced by the server
const COMMENT_MAX = 1000;
const NOTE_MAX = 2000;
const CAPTION_MAX = 300;
const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EVIDENCE_TYPES = ["image/jpeg", "image/png", "application/pdf"];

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
const STATUS_BADGES = {
  Reported: { bg: "#DBEAFE", color: "#1D4ED8" },
  Acknowledged: { bg: "#FEF3C7", color: "#B45309" },
  "In Progress": { bg: "#FEF3C7", color: "#B45309" },
  Resolved: { bg: "#D1FAE5", color: "#065F46" },
  Rejected: { bg: "#FEE2E2", color: "#B91C1C" },
};

// FIX: add items from a new page without duplicating ones we already have
// (posting a comment and then clicking "Load more" used to show it twice)
const mergeById = (existing, incoming) => {
  const seen = new Set(existing.map((item) => item._id));
  return [...existing, ...incoming.filter((item) => !seen.has(item._id))];
};

// FIX: one place that describes every activity type. Unknown types get a readable fallback
// instead of an empty row.
const describeActivity = (log) => {
  switch (log.action) {
    case "ISSUE_CREATED":
      return "🏛️ Issue reported";
    case "COMMENT_ADDED":
      return "💬 Comment added";
    case "COMMENT_DELETED":
      return "🗑️ Comment removed";
    case "INVESTIGATION_NOTE_ADDED":
      return "🔍 Investigation note added";
    case "EVIDENCE_UPLOADED":
      return `📎 Evidence uploaded${log.metadata?.fileType ? ` (${log.metadata.fileType})` : ""}`;
    case "EVIDENCE_DELETED":
      return "🗑️ Evidence removed";
    case "EVIDENCE_VISIBILITY_CHANGED":
      return log.to === "private"
        ? "🔒 Evidence made private"
        : "🌐 Evidence made public";
    case "STATUS_CHANGED":
      return `🔄 Status: "${log.from}" → "${log.to}"`;
    case "PRIORITY_CHANGED":
      return `🚩 Priority: "${log.from}" → "${log.to}"`;
    case "SEVERITY_CHANGED":
      return `⚠️ Severity: "${log.from}" → "${log.to}"`;
    default:
      return `• ${String(log.action).replace(/_/g, " ").toLowerCase()}`;
  }
};

const IssueDetailPage = () => {
  const { issueId } = useParams();
  const { user } = useContext(AuthContext);
  const { notify, toastElement } = useToast(); // FIX: toasts instead of alert()

  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [upvoting, setUpvoting] = useState(false);
  const [resolvedCoords, setResolvedCoords] = useState(null);

  // Public Comments
  const [publicComments, setPublicComments] = useState([]);
  const [publicPage, setPublicPage] = useState(1);
  const [hasMorePublic, setHasMorePublic] = useState(false);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);

  // Investigation Notes
  const [notes, setNotes] = useState([]);
  const [notesPage, setNotesPage] = useState(1);
  const [hasMoreNotes, setHasMoreNotes] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [investigationNoteText, setInvestigationNoteText] = useState("");
  const [submittingNote, setSubmittingNote] = useState(false);

  // Edit State
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editCommentText, setEditCommentText] = useState("");
  const [submittingEdit, setSubmittingEdit] = useState(false);

  // Evidence State
  const [evidenceList, setEvidenceList] = useState([]);
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidenceCaption, setEvidenceCaption] = useState("");
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [evidencePrivate, setEvidencePrivate] = useState(false); // NEW (feature D, admins): keep new evidence private
  const [evidencePreview, setEvidencePreview] = useState(null);
  const fileInputRef = useRef(null);

  // Activity Log
  const [activityLog, setActivityLog] = useState([]);

  // AI State
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [explainedNotes, setExplainedNotes] = useState({});
  const [isExplaining, setIsExplaining] = useState({});

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------

  const fetchActivity = async () => {
    try {
      const res = await api.get(`/issues/${issueId}/activity`);
      setActivityLog(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEvidence = async () => {
    try {
      const res = await api.get(`/issues/${issueId}/evidence`);
      setEvidenceList(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPublicComments = async (pageToLoad = 1) => {
    setLoadingPublic(true);
    try {
      const res = await api.get(`/issues/${issueId}/comments`, {
        params: { type: "public_comment", page: pageToLoad, limit: 5 },
      });
      setPublicComments((prev) =>
        pageToLoad === 1
          ? res.data.comments
          : mergeById(prev, res.data.comments),
      );
      setHasMorePublic(res.data.page < res.data.pages);
      setPublicPage(res.data.page);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPublic(false);
    }
  };

  const fetchInvestigationNotes = async (pageToLoad = 1) => {
    setLoadingNotes(true);
    try {
      const res = await api.get(`/issues/${issueId}/comments`, {
        params: { type: "investigation_note", page: pageToLoad, limit: 5 },
      });
      setNotes((prev) =>
        pageToLoad === 1
          ? res.data.comments
          : mergeById(prev, res.data.comments),
      );
      setHasMoreNotes(res.data.page < res.data.pages);
      setNotesPage(res.data.page);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingNotes(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    // FIX: start clean when moving from one issue to another (stale data used to linger)
    setLoading(true);
    setError(null);
    setIssue(null);
    setResolvedCoords(null);
    setPublicComments([]);
    setNotes([]);
    setEvidenceList([]);
    setActivityLog([]);

    const fetchIssue = async () => {
      try {
        const response = await api.get(`/issues/${issueId}`);
        if (!cancelled) setIssue(response.data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.status === 404
              ? "This issue does not exist or was deleted."
              : getErrorMessage(err, "Failed to fetch issue details"),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchIssue();
    fetchPublicComments(1);
    fetchEvidence();
    fetchActivity();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueId]);

  useEffect(() => {
    if (user && user.role === "Admin") {
      fetchInvestigationNotes(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, issueId]);

  // FIX: the server stores the pin at issue.location.coordinates ([lon, lat]).
  // The old code looked for issue.coordinates, which never exists, so the saved pin was ignored
  // and the address was looked up again on every page view.
  const storedCoords = issue?.location?.coordinates;
  const hasStoredCoords =
    Array.isArray(storedCoords) &&
    storedCoords.length === 2 &&
    storedCoords.every((n) => Number.isFinite(n));
  const issueAddress = issue?.address;

  // Only look the address up when there is no saved pin (older issues)
  useEffect(() => {
    if (!issueAddress || hasStoredCoords) return undefined;
    let cancelled = false;
    const geocode = async () => {
      try {
        const q = encodeURIComponent(issueAddress);
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && data[0]) {
          setResolvedCoords([parseFloat(data[0].lon), parseFloat(data[0].lat)]);
        }
      } catch (err) {
        // ignore
      }
    };
    geocode();
    return () => {
      cancelled = true;
    };
  }, [issueAddress, hasStoredCoords]);

  // Preview for the evidence file chosen
  useEffect(() => {
    if (!evidenceFile) {
      setEvidencePreview(null);
      return undefined;
    }
    if (evidenceFile.type.startsWith("image/")) {
      const objectUrl = URL.createObjectURL(evidenceFile);
      setEvidencePreview({
        type: "image",
        url: objectUrl,
        name: evidenceFile.name,
      });
      return () => URL.revokeObjectURL(objectUrl);
    }
    setEvidencePreview({ type: "document", name: evidenceFile.name });
    return undefined;
  }, [evidenceFile]);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  const handleShare = async () => {
    if (!issue.publicId)
      return notify("This issue does not have a public link yet.", "error");
    const url = `${window.location.origin}/case/${issue.publicId}`;
    try {
      await navigator.clipboard.writeText(url);
      notify("Public link copied to clipboard.");
    } catch (err) {
      // Clipboard is unavailable on non-secure pages: let the user copy it by hand
      window.prompt("Copy this public link:", url);
    }
    return undefined;
  };

  const handleAnalyzeIssue = async () => {
    setIsAnalyzing(true);
    try {
      const res = await api.post("/ai/analyze-issue", {
        title: issue.title,
        description: issue.description,
      });
      setAiAnalysis(res.data.analysis);
    } catch (err) {
      notify(getErrorMessage(err, "Failed to analyze issue."), "error");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSummarizeCase = async () => {
    setIsSummarizing(true);
    try {
      const details = `Title: ${issue.title}\nStatus: ${issue.status}\nDescription: ${issue.description}`;
      const res = await api.post("/ai/summarize-case", {
        issueDetails: details,
      });
      setAiSummary(res.data.summary);
    } catch (err) {
      notify(getErrorMessage(err, "Failed to summarize case."), "error");
    } finally {
      setIsSummarizing(false);
    }
  };

  // NEW: this existed but nothing ever called it. It is now an "Explain simply" button on admin notes.
  const handleExplainNote = async (noteId, noteText) => {
    setIsExplaining((prev) => ({ ...prev, [noteId]: true }));
    try {
      const res = await api.post("/ai/explain-note", { note: noteText });
      setExplainedNotes((prev) => ({
        ...prev,
        [noteId]: res.data.explanation,
      }));
    } catch (err) {
      notify(getErrorMessage(err, "Failed to explain note."), "error");
    } finally {
      setIsExplaining((prev) => ({ ...prev, [noteId]: false }));
    }
  };

  const handleUpvote = async () => {
    setUpvoting(true);
    try {
      const response = await api.post(`/issues/${issueId}/upvote`);
      // FIX: keep the upvotes list in sync too, so the button can show whether YOU have upvoted
      setIssue((prev) => {
        const mine = String(user._id);
        const list = prev.upvotes || [];
        const already = list.some((id) => String(id) === mine);
        return {
          ...prev,
          upvotes: already
            ? list.filter((id) => String(id) !== mine)
            : [...list, user._id],
          upvoteCount: response.data.upvoteCount,
        };
      });
    } catch (err) {
      notify(
        getErrorMessage(err, "Failed to toggle upvote. Please try again."),
        "error",
      );
    } finally {
      setUpvoting(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    try {
      const response = await api.post(`/issues/${issueId}/comments`, {
        text: commentText,
      });
      // FIX: with more pages still to load, appending would put the comment out of order
      // (and "Load more" would then show it a second time), so only append on the last page.
      if (hasMorePublic) {
        notify(
          'Comment posted. Use "Load More Comments" to see it at the end of the thread.',
        );
      } else {
        setPublicComments((prev) => mergeById(prev, [response.data]));
      }
      setCommentText("");
      fetchActivity();
    } catch (err) {
      notify(getErrorMessage(err, "Failed to post comment."), "error");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleAddInvestigationNote = async (e) => {
    e.preventDefault();
    if (!investigationNoteText.trim()) return;
    setSubmittingNote(true);
    try {
      const response = await api.post(
        `/issues/${issueId}/comments/investigation`,
        { text: investigationNoteText },
      );
      if (hasMoreNotes) {
        notify(
          'Note added. Use "Load More Notes" to see it at the end of the list.',
        );
      } else {
        setNotes((prev) => mergeById(prev, [response.data]));
      }
      setInvestigationNoteText("");
      fetchActivity();
    } catch (err) {
      notify(
        getErrorMessage(err, "Failed to post investigation note."),
        "error",
      );
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleDeleteComment = async (commentId, type) => {
    if (!window.confirm("Are you sure you want to delete this?")) return;
    try {
      await api.delete(`/issues/${issueId}/comments/${commentId}`);
      if (type === "investigation_note") {
        setNotes((prev) => prev.filter((c) => c._id !== commentId));
      } else {
        setPublicComments((prev) => prev.filter((c) => c._id !== commentId));
      }
      notify("Deleted.");
      fetchActivity();
    } catch (err) {
      notify(getErrorMessage(err, "Failed to delete comment."), "error");
    }
  };

  const handleEditClick = (comment) => {
    setEditingCommentId(comment._id);
    setEditCommentText(comment.text);
  };

  const handleCancelEdit = () => {
    setEditingCommentId(null);
    setEditCommentText("");
  };

  const submitEdit = async (type) => {
    if (!editCommentText.trim()) return;
    setSubmittingEdit(true);
    try {
      const res = await api.patch(
        `/issues/${issueId}/comments/${editingCommentId}`,
        { text: editCommentText },
      );
      const updated = res.data;
      if (type === "investigation_note") {
        setNotes((prev) =>
          prev.map((c) => (c._id === updated._id ? updated : c)),
        );
      } else {
        setPublicComments((prev) =>
          prev.map((c) => (c._id === updated._id ? updated : c)),
        );
      }
      setEditingCommentId(null);
      setEditCommentText("");
      notify("Updated.");
    } catch (err) {
      notify(getErrorMessage(err, "Failed to update comment."), "error");
    } finally {
      setSubmittingEdit(false);
    }
  };

  // FIX: check the file here instead of letting the server reject it after the upload
  const handleEvidenceFileChange = (e) => {
    const file = e.target.files[0] || null;
    if (!file) {
      setEvidenceFile(null);
      return;
    }
    if (!ALLOWED_EVIDENCE_TYPES.includes(file.type)) {
      notify("Please choose a JPG, PNG or PDF file.", "error");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_EVIDENCE_BYTES) {
      notify("File is too large (maximum 10 MB).", "error");
      e.target.value = "";
      return;
    }
    setEvidenceFile(file);
  };

  const handleClearEvidenceFile = () => {
    setEvidenceFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleEvidenceUpload = async (e) => {
    e.preventDefault();
    if (!evidenceFile) return;
    setUploadingEvidence(true);
    const formData = new FormData();
    formData.append("file", evidenceFile);
    if (evidenceCaption.trim())
      formData.append("caption", evidenceCaption.trim());
    if (user && user.role === "Admin" && evidencePrivate)
      formData.append("isPublic", "false");

    try {
      // FIX: no manual Content-Type (axios adds the multipart boundary) and a longer timeout for big files
      const res = await api.post(`/issues/${issueId}/evidence`, formData, {
        timeout: 60000,
      });
      setEvidenceList((prev) => [res.data, ...prev]);
      setEvidenceFile(null);
      setEvidenceCaption("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setEvidencePrivate(false);
      notify("Evidence uploaded.");
      fetchActivity();
    } catch (err) {
      notify(getErrorMessage(err, "Upload failed."), "error");
    } finally {
      setUploadingEvidence(false);
    }
  };

  // NEW (feature D): admins switch evidence between public and private
  const handleToggleEvidenceVisibility = async (ev) => {
    const makePublic = ev.isPublic === false;
    try {
      const res = await api.patch(
        `/issues/${issueId}/evidence/${ev._id}/visibility`,
        { isPublic: makePublic },
      );
      setEvidenceList((prev) =>
        prev.map((e) =>
          e._id === ev._id ? { ...e, isPublic: res.data.isPublic } : e,
        ),
      );
      notify(
        makePublic
          ? "Evidence is now public."
          : "Evidence is now private (admins only).",
      );
      fetchActivity();
    } catch (err) {
      notify(getErrorMessage(err, "Failed to change visibility."), "error");
    }
  };

  const handleDeleteEvidence = async (evidenceId) => {
    if (!window.confirm("Are you sure you want to delete this evidence?"))
      return;
    try {
      await api.delete(`/issues/${issueId}/evidence/${evidenceId}`);
      setEvidenceList((prev) => prev.filter((ev) => ev._id !== evidenceId));
      notify("Evidence deleted.");
      fetchActivity();
    } catch (err) {
      notify(getErrorMessage(err, "Failed to delete evidence."), "error");
    }
  };

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  const renderComment = (comment, type) => {
    const isAuthor = Boolean(
      user && comment.author && user._id === comment.author._id,
    );
    const isAdmin = Boolean(user && user.role === "Admin");
    const canDelete = isAuthor || isAdmin;
    const isEditing = editingCommentId === comment._id;
    const isNote = type === "investigation_note";
    const maxLen = isNote ? NOTE_MAX : COMMENT_MAX;

    return (
      <div
        key={comment._id}
        className={isNote ? "note-card" : "comment-card"}
        style={{
          padding: "1rem",
          backgroundColor: isNote ? "#fff" : "transparent",
          border: isNote ? "1px solid #ffeeba" : "1px solid #ddd",
          borderRadius: "4px",
          marginBottom: "1rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: "0.5rem",
          }}
        >
          <strong style={{ color: isNote ? "#856404" : "inherit" }}>
            {comment.author?.username || "Unknown"}{" "}
            {comment.isOfficialUpdate && !isNote && (
              <span style={{ color: "#1976d2" }}>(Official)</span>
            )}
          </strong>
          <span
            style={{ fontSize: "0.85rem", color: isNote ? "#856404" : "#666" }}
          >
            {new Date(comment.createdAt).toLocaleString()}
          </span>
        </div>

        {isEditing ? (
          <div style={{ marginTop: "0.5rem" }}>
            <textarea
              className="field-textarea"
              value={editCommentText}
              onChange={(e) => setEditCommentText(e.target.value)}
              disabled={submittingEdit}
              maxLength={maxLen}
              style={{
                width: "100%",
                marginBottom: "0.5rem",
                borderColor: isNote ? "#ffeeba" : "#ddd",
              }}
            />
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                onClick={() => submitEdit(type)}
                className="btn btn-primary"
                disabled={submittingEdit}
                style={{ padding: "0.25rem 0.5rem", fontSize: "0.85rem" }}
              >
                Save
              </button>
              <button
                onClick={handleCancelEdit}
                className="btn"
                disabled={submittingEdit}
                style={{ padding: "0.25rem 0.5rem", fontSize: "0.85rem" }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p style={{ margin: 0, color: "#333", whiteSpace: "pre-wrap" }}>
              {comment.text}
            </p>
            {(isNote || isAuthor || canDelete) && (
              <div
                style={{
                  marginTop: "0.5rem",
                  display: "flex",
                  gap: "0.75rem",
                  flexWrap: "wrap",
                }}
              >
                {isAuthor && (
                  <button
                    onClick={() => handleEditClick(comment)}
                    style={{
                      border: "none",
                      background: "none",
                      color: "#1976d2",
                      cursor: "pointer",
                      padding: 0,
                      fontSize: "0.85rem",
                    }}
                  >
                    Edit
                  </button>
                )}
                {canDelete && (
                  <button
                    onClick={() => handleDeleteComment(comment._id, type)}
                    style={{
                      border: "none",
                      background: "none",
                      color: "#dc3545",
                      cursor: "pointer",
                      padding: 0,
                      fontSize: "0.85rem",
                    }}
                  >
                    Delete
                  </button>
                )}
                {isNote && (
                  <button
                    onClick={() => handleExplainNote(comment._id, comment.text)}
                    disabled={isExplaining[comment._id]}
                    style={{
                      border: "none",
                      background: "none",
                      color: "#7C3AED",
                      cursor: "pointer",
                      padding: 0,
                      fontSize: "0.85rem",
                    }}
                  >
                    {isExplaining[comment._id]
                      ? "⏳ Explaining…"
                      : "✨ Explain simply"}
                  </button>
                )}
              </div>
            )}
            {isNote && explainedNotes[comment._id] && (
              <div className="ai-box" style={{ marginTop: "0.75rem" }}>
                <h4>✨ In plain language</h4>
                <p style={{ whiteSpace: "pre-wrap" }}>
                  {explainedNotes[comment._id]}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (loading)
    return (
      <div className="loading-state">
        <div className="loading-spinner"></div>Loading issue details…
      </div>
    );
  if (error) {
    return (
      <div className="empty-state" style={{ color: "var(--danger)" }}>
        <div style={{ fontSize: "2.5rem" }}>⚠️</div>
        {error}
        <div style={{ marginTop: "1rem" }}>
          <Link to="/" className="btn btn-secondary">
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }
  if (!issue) return <div className="empty-state">Issue not found.</div>;

  const statusBadge = STATUS_BADGES[issue.status] || {
    bg: "#F3F4F6",
    color: "#374151",
  };
  const mapCoords = hasStoredCoords ? storedCoords : resolvedCoords;
  const isAdminUser = Boolean(user && user.role === "Admin");
  const isReporter = Boolean(
    user && issue.reportedBy && issue.reportedBy._id === user._id,
  );
  // FIX: the server only accepts evidence from the reporter or an admin, so only they get the form
  const canAddEvidence = isAdminUser || isReporter;
  const hasUpvoted = Boolean(
    user &&
    Array.isArray(issue.upvotes) &&
    issue.upvotes.some((id) => String(id) === String(user._id)),
  );

  return (
    <div>
      {/* Breadcrumb */}
      <div
        style={{
          marginBottom: "1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <Link
          to="/"
          style={{
            color: "var(--text-muted)",
            fontWeight: 600,
            fontSize: "0.95rem",
          }}
        >
          ← Back to Dashboard
        </Link>
        <button
          onClick={handleShare}
          className="btn btn-secondary"
          style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
        >
          🔗 Share Public Link
        </button>
      </div>

      {/* Main Detail Card */}
      <div className="issue-detail-card">
        <div className="issue-detail-map">
          {mapCoords ? (
            <MapContainer
              key={mapCoords.join(",")}
              center={[mapCoords[1], mapCoords[0]]}
              zoom={15}
              style={{ width: "100%", height: "100%" }}
              zoomControl={false}
              scrollWheelZoom={false}
            >
              <TileLayer
                attribution="© OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Marker position={[mapCoords[1], mapCoords[0]]} />
              <ZoomControl position="topright" />
            </MapContainer>
          ) : (
            <div
              style={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-light)",
                gap: "1rem",
                background: "linear-gradient(135deg, #F3F4F6, #E5E7EB)",
              }}
            >
              <div style={{ fontSize: "3rem" }}>📍</div>
              <span style={{ fontSize: "0.95rem", fontWeight: 500 }}>
                Location map unavailable
              </span>
            </div>
          )}
        </div>

        <div className="issue-detail-content">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              marginBottom: "1.25rem",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                background: statusBadge.bg,
                color: statusBadge.color,
                padding: "0.4rem 1rem",
                borderRadius: "999px",
                fontSize: "0.8rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              {issue.status}
            </span>
            {issue.category && (
              <span
                style={{
                  background: "#F3F4F6",
                  color: "var(--text-muted)",
                  padding: "0.4rem 0.9rem",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                }}
              >
                {issue.category}
              </span>
            )}
          </div>
          <h1 className="issue-title">{issue.title}</h1>
          <p
            style={{
              color: "var(--text-muted)",
              lineHeight: 1.75,
              marginBottom: "1.5rem",
              fontSize: "1.05rem",
              whiteSpace: "pre-wrap",
            }}
          >
            {issue.description}
          </p>

          {/* FIX: the reporter's photo used to be hidden whenever a map was shown */}
          {issue.imageUrl && (
            <a
              href={issue.imageUrl}
              target="_blank"
              rel="noreferrer"
              style={{ display: "block", marginBottom: "1.5rem" }}
            >
              <img
                src={issue.imageUrl}
                alt={`Photo of the issue: ${issue.title}`}
                style={{
                  width: "100%",
                  maxHeight: "320px",
                  objectFit: "cover",
                  borderRadius: "12px",
                  border: "1px solid var(--border-light)",
                }}
              />
            </a>
          )}

          {user && (
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                flexWrap: "wrap",
                marginBottom: "1rem",
              }}
            >
              <button
                onClick={handleAnalyzeIssue}
                disabled={isAnalyzing}
                className="btn btn-ai"
                style={{ fontSize: "0.9rem", padding: "0.65rem 1.25rem" }}
              >
                {isAnalyzing ? "⏳ Analyzing…" : "🤖 Analyze Issue"}
              </button>
              <button
                onClick={handleSummarizeCase}
                disabled={isSummarizing}
                className="btn btn-ai"
                style={{ fontSize: "0.9rem", padding: "0.65rem 1.25rem" }}
              >
                {isSummarizing ? "⏳ Summarizing…" : "📋 Summarize Case"}
              </button>
            </div>
          )}
          {aiAnalysis && (
            <div className="ai-box">
              <h4>🤖 AI Analysis</h4>
              <p style={{ whiteSpace: "pre-wrap" }}>{aiAnalysis}</p>
            </div>
          )}
          {aiSummary && (
            <div className="ai-box">
              <h4>📋 AI Case Summary</h4>
              <p style={{ whiteSpace: "pre-wrap" }}>{aiSummary}</p>
            </div>
          )}

          <div className="meta">
            <div>
              <div className="meta-label">Address</div>
              <div className="meta-value">{issue.address || "—"}</div>
            </div>
            <div>
              <div className="meta-label">Reported</div>
              <div className="meta-value">
                {new Date(issue.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </div>
            </div>
            <div>
              <div className="meta-label">Reported by</div>
              <div className="meta-value">
                {issue.reportedBy?.username || "Unknown"}
              </div>
            </div>
            <div>
              <div className="meta-label">Priority</div>
              <div className="meta-value">
                <span
                  style={{
                    background: LEVEL_BG[issue.priority] || "#F3F4F6",
                    color: LEVEL_COLORS[issue.priority] || "#374151",
                    padding: "0.2rem 0.75rem",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                  }}
                >
                  {issue.priority || "Medium"}
                </span>
              </div>
            </div>
            <div>
              <div className="meta-label">Severity</div>
              <div className="meta-value">
                <span
                  style={{
                    background: LEVEL_BG[issue.severity] || "#F3F4F6",
                    color: LEVEL_COLORS[issue.severity] || "#374151",
                    padding: "0.2rem 0.75rem",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                  }}
                >
                  {issue.severity || "Medium"}
                </span>
              </div>
            </div>
          </div>

          {issue.status === "Resolved" && issue.resolvedAt && (
            <div
              style={{
                padding: "1.25rem",
                background: "#D1FAE5",
                border: "1px solid #A7F3D0",
                borderRadius: "14px",
                marginBottom: "1rem",
              }}
            >
              <p
                style={{
                  fontWeight: 700,
                  color: "#065F46",
                  margin: "0 0 0.4rem",
                }}
              >
                ✅ Resolved
              </p>
              <p style={{ color: "#065F46", fontSize: "0.9rem", margin: 0 }}>
                {issue.resolvedBy && (
                  <span>
                    By <strong>{issue.resolvedBy.username}</strong> ·{" "}
                  </span>
                )}
                {new Date(issue.resolvedAt).toLocaleString()}
              </p>
              {issue.resolutionSummary && (
                <p style={{ color: "#065F46", margin: "0.75rem 0 0" }}>
                  <strong>Summary:</strong> {issue.resolutionSummary}
                </p>
              )}
            </div>
          )}

          <div className="card-divider" />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>
              ▲ {issue.upvoteCount}{" "}
              {issue.upvoteCount === 1 ? "upvote" : "upvotes"}
            </span>
            {user ? (
              // FIX: the button now shows whether you have already upvoted
              <button
                className={`btn ${hasUpvoted ? "btn-secondary" : "btn-primary"}`}
                style={{ padding: "0.6rem 1.5rem" }}
                onClick={handleUpvote}
                disabled={upvoting}
                aria-pressed={hasUpvoted}
              >
                {upvoting
                  ? "…"
                  : hasUpvoted
                    ? "✓ Upvoted (click to remove)"
                    : "▲ Upvote"}
              </button>
            ) : (
              <Link to="/login" className="btn btn-secondary">
                Login to upvote
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Evidence + Activity (FIX: auto-fit so the two cards stack on phones) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "2rem",
          marginBottom: "2rem",
        }}
      >
        <div
          style={{
            background: "var(--card-bg)",
            borderRadius: "16px",
            padding: "2rem",
            border: "1px solid var(--border-light)",
          }}
        >
          <h3 style={{ marginBottom: "1.25rem" }}>📎 Evidence</h3>
          {evidenceList.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
                marginBottom: "1.5rem",
              }}
            >
              {evidenceList.map((ev) => (
                <div
                  key={ev._id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "0.85rem",
                    background: "var(--bg-color)",
                    borderRadius: "12px",
                    border: "1px solid var(--border-light)",
                  }}
                >
                  {ev.fileType === "image" ? (
                    <a href={ev.url} target="_blank" rel="noreferrer">
                      <img
                        src={ev.url}
                        alt="Evidence"
                        style={{
                          width: "52px",
                          height: "52px",
                          objectFit: "cover",
                          borderRadius: "8px",
                          flexShrink: 0,
                        }}
                      />
                    </a>
                  ) : (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      <div
                        style={{
                          width: "52px",
                          height: "52px",
                          background: "#FEF3C7",
                          borderRadius: "8px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "1.5rem",
                          flexShrink: 0,
                        }}
                      >
                        📄
                      </div>
                    </a>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {ev.caption && (
                      <p
                        style={{
                          fontWeight: 600,
                          fontSize: "0.9rem",
                          margin: "0 0 0.2rem",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {ev.caption}
                      </p>
                    )}
                    <p
                      style={{
                        fontSize: "0.8rem",
                        color: "var(--text-light)",
                        margin: 0,
                      }}
                    >
                      by {ev.uploadedBy?.username || "Unknown"}
                      {ev.isPublic === false && (
                        <span
                          style={{
                            marginLeft: "0.5rem",
                            background: "#FEF3C7",
                            color: "#92400E",
                            padding: "0.1rem 0.5rem",
                            borderRadius: "6px",
                            fontSize: "0.7rem",
                            fontWeight: 700,
                          }}
                        >
                          🔒 PRIVATE
                        </span>
                      )}
                    </p>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.25rem",
                      alignItems: "flex-end",
                    }}
                  >
                    {isAdminUser && (
                      <button
                        onClick={() => handleToggleEvidenceVisibility(ev)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          fontWeight: 600,
                        }}
                      >
                        {ev.isPublic === false
                          ? "🌐 Make public"
                          : "🔒 Make private"}
                      </button>
                    )}
                    {user &&
                      (user.role === "Admin" ||
                        ev.uploadedBy?._id === user._id) && (
                        <button
                          onClick={() => handleDeleteEvidence(ev._id)}
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--danger)",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                          }}
                        >
                          Delete
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: "var(--text-muted)", marginBottom: "1rem" }}>
              No evidence uploaded yet.
            </p>
          )}

          {canAddEvidence ? (
            <form
              onSubmit={handleEvidenceUpload}
              style={{
                borderTop: "1px solid var(--border-light)",
                paddingTop: "1.25rem",
              }}
            >
              <p
                style={{
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  marginBottom: "0.75rem",
                }}
              >
                Add Evidence
              </p>
              {/* FIX: only the types the server accepts */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleEvidenceFileChange}
                accept="image/jpeg,image/png,application/pdf"
                disabled={uploadingEvidence}
                style={{
                  display: evidenceFile ? "none" : "block",
                  marginBottom: "0.75rem",
                }}
              />
              {evidencePreview && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "0.75rem",
                    background: "var(--bg-color)",
                    borderRadius: "10px",
                    marginBottom: "0.75rem",
                    border: "1px solid var(--border-light)",
                  }}
                >
                  {evidencePreview.type === "image" ? (
                    <img
                      src={evidencePreview.url}
                      alt="Preview"
                      style={{
                        width: "48px",
                        height: "48px",
                        objectFit: "cover",
                        borderRadius: "8px",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "48px",
                        height: "48px",
                        background: "#FEF3C7",
                        borderRadius: "8px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "1.5rem",
                      }}
                    >
                      📄
                    </div>
                  )}
                  <p
                    style={{
                      flex: 1,
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      margin: 0,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {evidencePreview.name}
                  </p>
                  <button
                    type="button"
                    onClick={handleClearEvidenceFile}
                    disabled={uploadingEvidence}
                    style={{
                      background: "var(--danger-bg)",
                      color: "var(--danger)",
                      border: "none",
                      borderRadius: "6px",
                      padding: "0.3rem 0.6rem",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
              {isAdminUser && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    fontSize: "0.85rem",
                    color: "var(--text-muted)",
                    marginBottom: "0.75rem",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={evidencePrivate}
                    onChange={(e) => setEvidencePrivate(e.target.checked)}
                    disabled={uploadingEvidence}
                    style={{ width: "auto", margin: 0 }}
                  />
                  🔒 Keep private (admins only)
                </label>
              )}
              <input
                type="text"
                placeholder="Caption (optional)"
                value={evidenceCaption}
                onChange={(e) => setEvidenceCaption(e.target.value)}
                maxLength={CAPTION_MAX}
                disabled={uploadingEvidence}
                style={{ marginBottom: "0.75rem" }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!evidenceFile || uploadingEvidence}
                style={{ width: "100%" }}
              >
                {uploadingEvidence ? "⏳ Uploading…" : "⬆ Upload Evidence"}
              </button>
            </form>
          ) : (
            user && (
              <p
                style={{
                  color: "var(--text-light)",
                  fontSize: "0.85rem",
                  borderTop: "1px solid var(--border-light)",
                  paddingTop: "1rem",
                }}
              >
                Only the person who reported this issue, or an admin, can add
                evidence.
              </p>
            )
          )}
        </div>

        {/* Activity Log */}
        <div
          style={{
            background: "var(--card-bg)",
            borderRadius: "16px",
            padding: "2rem",
            border: "1px solid var(--border-light)",
          }}
        >
          <h3 style={{ marginBottom: "1.25rem" }}>📅 Activity Timeline</h3>
          {activityLog.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>
              No activity recorded yet.
            </p>
          ) : (
            <div
              style={{
                borderLeft: "2px solid var(--border-light)",
                paddingLeft: "1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
              }}
            >
              {activityLog.map((log) => {
                const dotColor =
                  log.action === "STATUS_CHANGED"
                    ? "var(--primary)"
                    : log.action === "INVESTIGATION_NOTE_ADDED"
                      ? "var(--accent)"
                      : "var(--text-light)";
                return (
                  <div key={log._id} style={{ position: "relative" }}>
                    <div
                      style={{
                        position: "absolute",
                        left: "-1.55rem",
                        top: "4px",
                        width: "10px",
                        height: "10px",
                        borderRadius: "50%",
                        background: dotColor,
                        border: "2px solid var(--card-bg)",
                        boxShadow: `0 0 0 2px ${dotColor}40`,
                      }}
                    />
                    <p
                      style={{ margin: 0, fontSize: "0.9rem", fontWeight: 500 }}
                    >
                      {describeActivity(log)}
                    </p>
                    <p
                      style={{
                        margin: "0.2rem 0 0",
                        fontSize: "0.8rem",
                        color: "var(--text-light)",
                      }}
                    >
                      by{" "}
                      <strong style={{ color: "var(--text-muted)" }}>
                        {log.actor?.username || "Unknown"}
                      </strong>
                      {log.actor?.role === "Admin" ? " (Admin)" : ""} ·{" "}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Comments Section */}
      <div
        style={{
          background: "var(--card-bg)",
          borderRadius: "16px",
          padding: "2rem",
          marginBottom: "2rem",
          border: "1px solid var(--border-light)",
        }}
      >
        <h3 style={{ marginBottom: "1.5rem" }}>💬 Public Comments</h3>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
            marginBottom: "1.5rem",
          }}
        >
          {publicComments.length > 0 ? (
            publicComments.map((c) => renderComment(c, "public_comment"))
          ) : (
            <p style={{ color: "var(--text-muted)" }}>
              No comments yet — be the first!
            </p>
          )}
        </div>
        {hasMorePublic && (
          <button
            onClick={() => fetchPublicComments(publicPage + 1)}
            className="btn btn-secondary"
            disabled={loadingPublic}
            style={{ marginBottom: "1.5rem" }}
          >
            {loadingPublic ? "⏳ Loading…" : "Load More Comments"}
          </button>
        )}
        {user ? (
          <form
            onSubmit={handleAddComment}
            style={{
              borderTop: "1px solid var(--border-light)",
              paddingTop: "1.5rem",
            }}
          >
            <p
              style={{
                fontWeight: 700,
                fontSize: "0.95rem",
                marginBottom: "0.75rem",
              }}
            >
              Add a comment
            </p>
            <textarea
              placeholder="Share an update, observation, or question…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              disabled={submittingComment}
              maxLength={COMMENT_MAX}
              required
              rows={3}
              style={{ marginBottom: "0.25rem", resize: "vertical" }}
            />
            <p
              style={{
                margin: "0 0 0.75rem",
                fontSize: "0.78rem",
                color: "var(--text-light)",
                textAlign: "right",
              }}
            >
              {commentText.length}/{COMMENT_MAX}
            </p>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submittingComment}
            >
              {submittingComment ? "⏳ Posting…" : "💬 Post Comment"}
            </button>
          </form>
        ) : (
          <div
            style={{
              borderTop: "1px solid var(--border-light)",
              paddingTop: "1.5rem",
            }}
          >
            <p style={{ color: "var(--text-muted)" }}>
              <Link
                to="/login"
                style={{ color: "var(--primary)", fontWeight: 700 }}
              >
                Sign in
              </Link>{" "}
              to post a comment.
            </p>
          </div>
        )}
      </div>

      {/* Investigation Notes (Admin only) */}
      {isAdminUser && (
        <div
          style={{
            background: "#FDF3E8",
            borderRadius: "16px",
            padding: "2rem",
            marginBottom: "2rem",
            border: "1px solid #F6D7BC",
          }}
        >
          <h3
            style={{
              marginBottom: "1.5rem",
              color: "var(--accent)",
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
            }}
          >
            🔍 Investigation Notes{" "}
            <span
              style={{
                fontSize: "0.72rem",
                background: "var(--accent)",
                color: "#fff",
                padding: "0.2rem 0.6rem",
                borderRadius: "6px",
                fontWeight: 700,
              }}
            >
              ADMIN ONLY
            </span>
          </h3>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
              marginBottom: "1.5rem",
            }}
          >
            {notes.length > 0 ? (
              notes.map((n) => renderComment(n, "investigation_note"))
            ) : (
              <p style={{ color: "#7A3C1E" }}>No investigation notes yet.</p>
            )}
          </div>
          {hasMoreNotes && (
            <button
              onClick={() => fetchInvestigationNotes(notesPage + 1)}
              className="btn btn-secondary"
              disabled={loadingNotes}
              style={{ marginBottom: "1.5rem" }}
            >
              {loadingNotes ? "⏳ Loading…" : "Load More Notes"}
            </button>
          )}
          <form
            onSubmit={handleAddInvestigationNote}
            style={{ borderTop: "1px solid #F6D7BC", paddingTop: "1.5rem" }}
          >
            <p
              style={{
                fontWeight: 700,
                fontSize: "0.95rem",
                color: "var(--accent)",
                marginBottom: "0.75rem",
              }}
            >
              Add Investigation Note
            </p>
            <textarea
              placeholder="Internal admin note — not visible to citizens…"
              value={investigationNoteText}
              onChange={(e) => setInvestigationNoteText(e.target.value)}
              disabled={submittingNote}
              maxLength={NOTE_MAX}
              required
              rows={3}
              style={{
                marginBottom: "0.75rem",
                resize: "vertical",
                borderColor: "#F6D7BC",
              }}
            />
            <button
              type="submit"
              className="btn btn-ai"
              disabled={submittingNote}
            >
              {submittingNote ? "⏳ Adding…" : "🔍 Add Note"}
            </button>
          </form>
        </div>
      )}

      {toastElement}
    </div>
  );
};

export default IssueDetailPage;
