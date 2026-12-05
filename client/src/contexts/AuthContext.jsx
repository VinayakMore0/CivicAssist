import React, { createContext, useState, useEffect, useCallback } from "react";
import api from "../services/api";

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setUser(null);
  }, []);

  // FIX: api.js announces an expired/invalid token with an "auth:expired" event.
  // Log the user out cleanly instead of leaving a stale "logged in" screen.
  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, []);

  useEffect(() => {
    const loadUser = async () => {
      if (localStorage.getItem("token")) {
        // The api interceptor adds the token to the headers for us
        try {
          const res = await api.get("/auth/user");
          setUser(res.data);
        } catch (err) {
          // FIX: only log out when the server says the token is bad.
          // Before, ANY error (even the server restarting) signed the user out.
          const status = err.response?.status;
          if (status === 401 || status === 403 || status === 404) {
            logout();
          }
        }
      }
      setLoading(false);
    };

    loadUser();
  }, [logout]);

  // FIX: login and register now share this. It loads the full profile from /auth/user, so `user`
  // has the same shape (_id, username, email, role) right after login as it does after a page
  // refresh. Before, login stored { id, username, role } and a refresh stored the full user.
  const startSession = async (token) => {
    localStorage.setItem("token", token);
    try {
      const res = await api.get("/auth/user");
      setUser(res.data);
    } catch (err) {
      localStorage.removeItem("token");
      throw err;
    }
  };

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    await startSession(response.data.token);
  };

  const register = async (username, email, password) => {
    const res = await api.post("/auth/register", { username, email, password });
    await startSession(res.data.token);
  };

  const value = { user, loading, login, register, logout };

  return (
    <AuthContext.Provider value={value}>
      {/* FIX: show something while the session loads instead of a blank white page */}
      {loading ? (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: "60vh",
            color: "#666",
          }}
        >
          Loading…
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
