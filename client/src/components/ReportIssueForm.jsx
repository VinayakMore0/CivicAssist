import React, { useState, useRef, useEffect } from "react";
import api, { getErrorMessage } from "../services/api";
import { Link } from "react-router-dom";
import MapPicker from "./MapPicker";
import PhotoTriage from "./PhotoTriage"; // NEW: AI suggestions from the photo

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // matches the server limit
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png"]; // matches the server filter
const TITLE_MAX = 120; // matches the server limit
const DESCRIPTION_MAX = 2000; // matches the server limit

const labelStyle = {
  display: "block",
  fontWeight: 600,
  marginBottom: "0.4rem",
  color: "var(--text-main)",
};
const inputStyle = {
  width: "100%",
  padding: "0.75rem",
  borderRadius: "8px",
  border: "1px solid var(--border-light)",
  background: "#fff",
  fontSize: "0.95rem",
};

const reverseGeocode = async ([lon, lat]) => {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.display_name ? data.display_name : null;
  } catch (err) {
    return null;
  }
};

const ReportIssueForm = () => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Other");
  const [priority, setPriority] = useState("Medium");
  const [severity, setSeverity] = useState("Medium");
  const [address, setAddress] = useState("");
  const [coordinates, setCoordinates] = useState(null); // [lon, lat]
  const [suggestions, setSuggestions] = useState([]);

  const [image, setImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");

  const [isImproving, setIsImproving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nearby, setNearby] = useState([]); // NEW (feature C): similar open issues near the chosen spot
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [upvotingNearbyId, setUpvotingNearbyId] = useState(null);
  const [createdIssueId, setCreatedIssueId] = useState(null); // NEW: lets us link to the report just created

  // FIX: the message type is stored explicitly. The old code decided "error or success" with
  // message.includes('Failed') (case-sensitive), so "Image upload failed: ..." was shown in green.
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info"); // 'info' | 'error'
  const showMessage = (text, type = "info") => {
    setMessage(text);
    setMessageType(type);
  };

  const addrTimerRef = useRef(null);
  const addrAbortRef = useRef(null);
  const fileInputRef = useRef(null);
  // FIX: remembers the uploaded photo's URL, so retrying a failed submit does not upload it again
  const uploadedUrlRef = useRef("");

  // FIX: stop pending timers/requests when the form closes
  useEffect(() => {
    return () => {
      if (addrTimerRef.current) clearTimeout(addrTimerRef.current);
      if (addrAbortRef.current) addrAbortRef.current.abort();
    };
  }, []);

  // FIX: release the browser memory held by the photo preview (runs when it changes or on unmount)
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // NEW (feature C): once a spot is chosen, look for open issues already reported nearby
  useEffect(() => {
    if (!Array.isArray(coordinates) || coordinates.length !== 2) {
      setNearby([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setNearbyLoading(true);
      try {
        const res = await api.get("/issues/nearby", {
          params: { lng: coordinates[0], lat: coordinates[1], radius: 200 },
        });
        if (!cancelled) setNearby(res.data);
      } catch (err) {
        if (!cancelled) setNearby([]); // only a helpful hint, so a failure stays silent
      } finally {
        if (!cancelled) setNearbyLoading(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [coordinates]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // FIX: check here, not after the user has clicked Submit
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showMessage("Please choose a JPG or PNG image.", "error");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showMessage("Image is too large (maximum 10 MB).", "error");
      e.target.value = "";
      return;
    }

    uploadedUrlRef.current = ""; // a new file replaces any earlier upload
    setImage(file);
    setPreviewUrl(URL.createObjectURL(file));
    showMessage("Preview ready. Submit to upload and report.");
  };

  const handleAddressChange = (e) => {
    const val = e.target.value;
    setAddress(val);
    setCoordinates(null); // clear coordinates until the user selects a suggestion
    setSuggestions([]);
    showMessage("");

    if (addrTimerRef.current) clearTimeout(addrTimerRef.current);
    // FIX: cancel the previous request so a slow old response cannot overwrite newer suggestions
    if (addrAbortRef.current) addrAbortRef.current.abort();
    if (!val || val.length < 3) return;

    // debounce the request (600 ms: Nominatim asks clients not to send rapid-fire requests)
    addrTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      addrAbortRef.current = controller;
      try {
        const q = encodeURIComponent(val);
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${q}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setSuggestions(data || []);
      } catch (err) {
        // aborted or offline: ignore autocomplete errors silently
      }
    }, 600);
  };

  const pickSuggestion = (item) => {
    setAddress(item.display_name);
    setCoordinates([parseFloat(item.lon), parseFloat(item.lat)]);
    setSuggestions([]);
    showMessage("Location selected from address");
  };

  // NEW: the map picker finally used by the form. Clicking the map sets the pin and fills the address.
  const handleMapSelect = async (coords) => {
    setCoordinates(coords);
    setSuggestions([]);
    showMessage("Getting the address for this point...");
    const name = await reverseGeocode(coords);
    if (name) {
      setAddress(name);
      showMessage("Location set from the map");
    } else {
      showMessage(
        "Pin placed, but no address was found. Please type the address.",
      );
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      showMessage("Geolocation is not supported by your browser.", "error");
      return;
    }
    showMessage("Getting your location...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = [pos.coords.longitude, pos.coords.latitude];
        setCoordinates(coords);
        const name = await reverseGeocode(coords);
        if (name) {
          setAddress(name);
          showMessage("Location set from your device");
        } else {
          showMessage(
            "Location found, but no address. Please type the address.",
          );
        }
      },
      () =>
        showMessage(
          "Unable to retrieve your location. Check your browser permissions.",
          "error",
        ),
      { timeout: 10000 },
    );
  };

  const uploadImage = async () => {
    if (!image) return "";
    if (uploadedUrlRef.current) return uploadedUrlRef.current; // FIX: already uploaded on an earlier attempt

    setImageUploading(true);
    const formData = new FormData();
    formData.append("image", image);
    try {
      // FIX: no manual Content-Type (axios adds the multipart boundary itself) and a longer
      // timeout than the 15 s default, because a 10 MB photo on a slow connection needs it
      const res = await api.post("/upload", formData, { timeout: 60000 });
      uploadedUrlRef.current = res.data.imageUrl || "";
      return uploadedUrlRef.current;
    } catch (error) {
      showMessage(
        `Image upload failed: ${getErrorMessage(error, "Unknown error")}`,
        "error",
      );
      return "";
    } finally {
      setImageUploading(false);
    }
  };

  const handleImproveText = async () => {
    if (!description.trim()) {
      showMessage(
        "Please write a basic description first before improving.",
        "error",
      );
      return;
    }
    setIsImproving(true);
    try {
      const res = await api.post("/ai/improve-report", { draft: description });
      if (res.data && res.data.improvedText) {
        // FIX: the improved text must still fit the server's 2000 character limit
        setDescription(res.data.improvedText.slice(0, DESCRIPTION_MAX));
        showMessage("✨ Description improved with AI!");
      }
    } catch (err) {
      showMessage(
        getErrorMessage(err, "Failed to improve text with AI."),
        "error",
      );
    } finally {
      setIsImproving(false);
    }
  };

  // NEW (feature C): upvote an existing report instead of filing a duplicate
  const handleUpvoteNearby = async (issueId) => {
    setUpvotingNearbyId(issueId);
    try {
      const res = await api.post(`/issues/${issueId}/upvote`);
      setNearby((prev) =>
        prev.map((i) =>
          i._id === issueId
            ? { ...i, upvoted: true, upvoteCount: res.data.upvoteCount }
            : i,
        ),
      );
      showMessage("Thanks! Your upvote was added to the existing report.");
    } catch (err) {
      showMessage(
        getErrorMessage(err, "Could not upvote that issue."),
        "error",
      );
    } finally {
      setUpvotingNearbyId(null);
    }
  };

  // NEW: fill the form from the AI's suggestion (the user can still edit everything)
  const applyTriageSuggestion = ({
    title: suggestedTitle,
    description: suggestedDescription,
    category: suggestedCategory,
    severity: suggestedSeverity,
  }) => {
    setTitle(suggestedTitle.slice(0, TITLE_MAX));
    setDescription(suggestedDescription.slice(0, DESCRIPTION_MAX));
    setCategory(suggestedCategory);
    setSeverity(suggestedSeverity);
    showMessage(
      "AI suggestions applied. Please review them before submitting.",
    );
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setCategory("Other");
    setPriority("Medium");
    setSeverity("Medium");
    setAddress("");
    setCoordinates(null);
    setImage(null);
    setPreviewUrl("");
    uploadedUrlRef.current = "";
    if (fileInputRef.current) fileInputRef.current.value = ""; // FIX: also clears the file picker
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    showMessage("");
    setCreatedIssueId(null);

    // Basic client-side validation
    if (!title.trim() || !description.trim()) {
      showMessage("Please provide a title and description.", "error");
      return;
    }

    setSubmitting(true);
    let uploadedImageUrl = "";

    if (image) {
      uploadedImageUrl = await uploadImage();
      if (!uploadedImageUrl) {
        // uploadImage has already shown an error message
        setSubmitting(false);
        return;
      }
    }

    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        address,
        priority,
        severity,
      };

      // If the user typed an address but didn't pick a suggestion, try forward geocoding
      // so the coordinates can still be included.
      if (
        (!Array.isArray(coordinates) || coordinates.length !== 2) &&
        address &&
        address.length > 3
      ) {
        try {
          const q = encodeURIComponent(address);
          const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${q}`;
          const resGeo = await fetch(url, {
            headers: { Accept: "application/json" },
          });
          if (resGeo && resGeo.ok) {
            const geoData = await resGeo.json();
            if (Array.isArray(geoData) && geoData.length > 0) {
              const lon = parseFloat(geoData[0].lon);
              const lat = parseFloat(geoData[0].lat);
              if (Number.isFinite(lon) && Number.isFinite(lat)) {
                setCoordinates([lon, lat]);
                payload.coordinates = [lon, lat];
              }
            }
          }
        } catch (err) {
          // ignore geocoding errors, the server can still accept address-only reports
        }
      } else if (Array.isArray(coordinates) && coordinates.length === 2) {
        payload.coordinates = coordinates;
      }

      if (uploadedImageUrl) payload.imageUrl = uploadedImageUrl;

      const res = await api.post("/issues", payload);
      resetForm();
      setCreatedIssueId(res.data._id);
      showMessage("Issue reported successfully!");
    } catch (error) {
      showMessage(
        `Failed to report issue: ${getErrorMessage(error, "Unknown error")}`,
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || imageUploading;

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
      onSubmit={handleSubmit}
    >
      <div>
        <label htmlFor="issue-title" style={labelStyle}>
          📝 Title
        </label>
        <input
          id="issue-title"
          style={inputStyle}
          placeholder="e.g., Pothole on Main Street"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={TITLE_MAX}
          disabled={busy}
          required
        />
      </div>

      <div>
        <label htmlFor="issue-description" style={labelStyle}>
          📄 Description
        </label>
        <textarea
          id="issue-description"
          style={{ ...inputStyle, minHeight: "100px", resize: "vertical" }}
          placeholder="Provide details about the issue..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={DESCRIPTION_MAX}
          disabled={busy}
          required
        />
        <div
          style={{
            marginTop: "0.5rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: "0.78rem", color: "var(--text-light)" }}>
            {description.length}/{DESCRIPTION_MAX}
          </span>
          <button
            type="button"
            onClick={handleImproveText}
            disabled={isImproving || busy || !description.trim()}
            className="btn btn-ai"
            style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}
          >
            {isImproving ? "✨ Improving..." : "✨ Improve with AI"}
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "1.25rem",
        }}
      >
        <div>
          <label htmlFor="issue-category" style={labelStyle}>
            📌 Category
          </label>
          <select
            id="issue-category"
            style={inputStyle}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={busy}
            required
          >
            <option value="Pothole">Pothole</option>
            <option value="Streetlight">Streetlight</option>
            <option value="Garbage">Garbage</option>
            <option value="Water Leakage">Water Leakage</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label htmlFor="issue-priority" style={labelStyle}>
            🚩 Priority
          </label>
          <select
            id="issue-priority"
            style={inputStyle}
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            disabled={busy}
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.78rem",
              color: "var(--text-light)",
            }}
          >
            Critical priority can only be set by an Admin.
          </p>
        </div>

        <div>
          <label htmlFor="issue-severity" style={labelStyle}>
            ⚠️ Severity
          </label>
          <select
            id="issue-severity"
            style={inputStyle}
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            disabled={busy}
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.78rem",
              color: "var(--text-light)",
            }}
          >
            Critical severity can only be set by an Admin.
          </p>
        </div>
      </div>

      <div style={{ position: "relative" }}>
        <label htmlFor="issue-address" style={labelStyle}>
          📍 Address
        </label>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            id="issue-address"
            style={{ ...inputStyle, flex: 1, minWidth: "200px", width: "auto" }}
            value={address}
            onChange={handleAddressChange}
            disabled={busy}
            required
            placeholder="Type an address..."
            autoComplete="off"
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleUseMyLocation}
            disabled={busy}
          >
            Use my location
          </button>
        </div>
        {suggestions.length > 0 && (
          <ul
            style={{
              position: "absolute",
              zIndex: 1000,
              background: "#fff",
              border: "1px solid var(--border-light)",
              borderRadius: "8px",
              width: "100%",
              maxHeight: "200px",
              overflowY: "auto",
              listStyle: "none",
              padding: 0,
              margin: "4px 0 0",
              boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            }}
          >
            {suggestions.map((s) => (
              <li
                key={s.place_id ?? `${s.lat}-${s.lon}`}
                onClick={() => pickSuggestion(s)}
                style={{
                  padding: "0.75rem",
                  borderBottom: "1px solid #eee",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                }}
              >
                {s.display_name}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <label style={labelStyle}>🗺️ Or pick the spot on the map</label>
        <p
          style={{
            margin: "0 0 0.25rem",
            fontSize: "0.78rem",
            color: "var(--text-light)",
          }}
        >
          Click the map to drop a pin. The address fills in automatically.
        </p>
        <MapPicker initialCoords={coordinates} onSelect={handleMapSelect} />

        {/* NEW (feature C): similar open issues near the chosen spot */}
        {(nearbyLoading || nearby.length > 0) && (
          <div
            role="region"
            aria-label="Similar issues nearby"
            style={{
              marginTop: "1rem",
              background: "#FEF3C7",
              border: "1px solid #FDE68A",
              borderRadius: "12px",
              padding: "1rem 1.25rem",
            }}
          >
            <p
              style={{
                margin: "0 0 0.25rem",
                fontWeight: 700,
                color: "#92400E",
              }}
            >
              {nearbyLoading
                ? "Checking for similar issues nearby…"
                : `⚠️ ${nearby.length} open issue${nearby.length === 1 ? "" : "s"} already reported within 200 m`}
            </p>
            {!nearbyLoading && (
              <>
                <p
                  style={{
                    margin: "0 0 0.75rem",
                    fontSize: "0.85rem",
                    color: "#92400E",
                  }}
                >
                  Is yours one of these? Upvoting an existing report helps get
                  it fixed faster than a duplicate. You can still submit a new
                  report below.
                </p>
                <ul
                  style={{
                    listStyle: "none",
                    margin: 0,
                    padding: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.5rem",
                  }}
                >
                  {[...nearby]
                    .sort(
                      (a, b) =>
                        (b.category === category) - (a.category === category) ||
                        a.distanceMeters - b.distanceMeters,
                    )
                    .map((item) => (
                      <li
                        key={item._id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.75rem",
                          background: "#fff",
                          borderRadius: "10px",
                          padding: "0.65rem 0.85rem",
                          border: "1px solid #FDE68A",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Link
                            to={`/issue/${item._id}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              fontWeight: 700,
                              color: "var(--text-main)",
                              fontSize: "0.9rem",
                            }}
                          >
                            {item.title}
                          </Link>
                          <div
                            style={{
                              fontSize: "0.78rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            {item.category}
                            {item.category === category
                              ? " (same category)"
                              : ""}{" "}
                            · {item.status} · {item.distanceMeters} m away · ▲{" "}
                            {item.upvoteCount}
                          </div>
                        </div>
                        {item.upvoted ? (
                          <span
                            style={{
                              fontSize: "0.8rem",
                              color: "var(--success)",
                              fontWeight: 600,
                            }}
                          >
                            ✓ You upvoted
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => handleUpvoteNearby(item._id)}
                            disabled={upvotingNearbyId === item._id}
                            style={{
                              padding: "0.35rem 0.8rem",
                              fontSize: "0.8rem",
                            }}
                          >
                            {upvotingNearbyId === item._id
                              ? "…"
                              : "▲ Upvote this"}
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>

      <div>
        <label htmlFor="issue-photo" style={labelStyle}>
          📸 Upload Photo
        </label>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            background: "#fff",
            border: "1px solid var(--border-light)",
            padding: "0.75rem",
            borderRadius: "8px",
          }}
        >
          {/* FIX: only the types the server accepts (it rejects WebP/GIF) */}
          <input
            id="issue-photo"
            ref={fileInputRef}
            type="file"
            onChange={handleImageChange}
            accept="image/jpeg,image/png"
            disabled={busy}
          />
          <span style={{ fontSize: "0.9rem", color: "var(--text-light)" }}>
            {image ? image.name : "JPG or PNG, up to 10 MB"}
          </span>
        </div>
        {previewUrl && (
          <div style={{ marginTop: "0.75rem" }}>
            <img
              src={previewUrl}
              alt="Preview"
              style={{
                maxWidth: "100%",
                maxHeight: "200px",
                borderRadius: "8px",
                objectFit: "cover",
              }}
            />
            {/* NEW: key={previewUrl} resets the panel whenever a different photo is chosen */}
            <PhotoTriage
              key={previewUrl}
              file={image}
              onApply={applyTriageSuggestion}
              disabled={busy}
              hasText={Boolean(title.trim() || description.trim())}
            />
          </div>
        )}
      </div>

      <div style={{ marginTop: "0.5rem" }}>
        <button
          className="btn btn-primary"
          type="submit"
          disabled={busy}
          style={{ width: "100%", padding: "0.85rem", fontSize: "1rem" }}
        >
          {submitting
            ? "⏳ Submitting..."
            : imageUploading
              ? "⏳ Uploading image..."
              : "✅ Report Issue"}
        </button>
      </div>

      {message && (
        <div
          role={messageType === "error" ? "alert" : "status"}
          style={{
            padding: "1rem",
            background:
              messageType === "error"
                ? "var(--danger-bg)"
                : "var(--success-bg)",
            color: messageType === "error" ? "var(--danger)" : "var(--success)",
            borderRadius: "8px",
            fontSize: "0.9rem",
            fontWeight: 600,
            textAlign: "center",
          }}
        >
          {message}
        </div>
      )}

      {/* NEW: after a successful report, offer a direct link to it (route is /issue/:issueId in App.jsx) */}
      {createdIssueId && (
        <div style={{ textAlign: "center" }}>
          <Link to={`/issue/${createdIssueId}`} className="btn btn-secondary">
            View your report →
          </Link>
        </div>
      )}
    </form>
  );
};

export default ReportIssueForm;
