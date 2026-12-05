import axios from "axios";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";
const baseURL =
  import.meta.env.VITE_API_URL ||
  (isLocalhost && import.meta.env.DEV ? "http://localhost:5000/api" : "/api");

const api = axios.create({
  baseURL,
  timeout: 15000, // FIX: do not hang forever if the server is down
});

// Request interceptor to add the auth token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// FIX: handle an expired or invalid token.
// Clears the dead token and announces it with an "auth:expired" event. AuthContext can listen
// for that event and log the user out cleanly (we will wire that up when we review AuthContext).
// Failed login/register attempts are ignored, since a 401/400 there just means wrong credentials.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    const isAuthAttempt =
      url.includes("/auth/login") || url.includes("/auth/register");
    if (
      error.response?.status === 401 &&
      !isAuthAttempt &&
      localStorage.getItem("token")
    ) {
      localStorage.removeItem("token");
      window.dispatchEvent(new Event("auth:expired"));
    }
    return Promise.reject(error);
  },
);

// FIX: one place to turn any axios error into a message a user can read.
// Usage: catch (err) { setError(getErrorMessage(err)); }
export const getErrorMessage = (
  error,
  fallback = "Something went wrong. Please try again.",
) => {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === "ECONNABORTED")
    return "The server took too long to respond. Please try again.";
  if (error?.request)
    return "Cannot reach the server. Check your connection and try again.";
  return fallback;
};

export default api;
