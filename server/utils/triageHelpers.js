// Small pure helpers for AI photo triage. No database or network code here.

// The AI may suggest these severities. "Critical" is admin-only in this app (citizens get a 403 if
// they try to set it), so a "Critical" answer from the AI is lowered to "High".
const LEVELS = ["Low", "Medium", "High"];
const CONFIDENCE = ["low", "medium", "high"];

// The model is asked for JSON, but may still wrap it in a ```json fence or add a sentence around it.
const parseModelJson = (text) => {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    const value = JSON.parse(cleaned.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch (err) {
    return null;
  }
};

const clip = (value, max) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";

// Never trust the model's output: force every field into the values the form accepts.
const normaliseTriage = (raw, categories) => {
  let severity = raw.severity === "Critical" ? "High" : raw.severity;
  if (!LEVELS.includes(severity)) severity = "Medium";

  return {
    isCivicIssue: !(raw.isCivicIssue === false || raw.isCivicIssue === "false"),
    category: categories.includes(raw.category) ? raw.category : "Other",
    severity,
    title: clip(raw.title, 120),
    description: clip(raw.description, 600),
    confidence: CONFIDENCE.includes(raw.confidence) ? raw.confidence : "medium",
  };
};

// A cap on calls per (UTC) day, so the free quota (or your wallet, if billing was ever enabled)
// cannot be used up by accident or by abuse. It is kept in memory, so a server restart resets it.
const createDailyCounter = (limit, now = () => new Date()) => {
  let day = "";
  let count = 0;
  return {
    take() {
      const today = now().toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        count = 0;
      }
      if (count >= limit) return false;
      count += 1;
      return true;
    },
  };
};

module.exports = { parseModelJson, normaliseTriage, createDailyCounter };
