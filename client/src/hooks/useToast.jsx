import React, { useState, useCallback, useRef, useEffect } from "react";

// A tiny replacement for alert(). Usage:
//   const { notify, toastElement } = useToast();
//   notify('Saved!');                      // green
//   notify('Something failed', 'error');   // red
//   ...and render {toastElement} once somewhere in the component.
export const useToast = () => {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const notify = useCallback((text, type = "success") => {
    setToast({ text, type });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const isError = toast && toast.type === "error";

  const toastElement = toast ? (
    <div
      role={isError ? "alert" : "status"}
      style={{
        position: "fixed",
        bottom: "1.5rem",
        right: "1.5rem",
        zIndex: 2000,
        maxWidth: "min(420px, calc(100vw - 3rem))",
        padding: "0.9rem 1.2rem",
        borderRadius: "12px",
        fontSize: "0.9rem",
        fontWeight: 600,
        background: isError ? "var(--danger-bg)" : "var(--success-bg)",
        color: isError ? "var(--danger)" : "var(--success)",
        border: `1px solid ${isError ? "var(--danger)" : "var(--success)"}`,
        boxShadow: "0 8px 24px rgba(31,41,55,0.15)",
      }}
    >
      {toast.text}
    </div>
  ) : null;

  return { notify, toastElement };
};
