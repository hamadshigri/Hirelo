import axios from "axios";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;
if (process.env.NODE_ENV === "production" && !configuredApiUrl) {
  throw new Error("NEXT_PUBLIC_API_URL must be configured for production builds.");
}
const API_URL = configuredApiUrl || "http://localhost:5000";
if (process.env.NODE_ENV === "production" && !API_URL.startsWith("https://")) {
  throw new Error("NEXT_PUBLIC_API_URL must use HTTPS in production.");
}

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const body = error.response?.data;
    const message = body?.message
      || (error.response ? `Hirelo API request failed (${error.response.status}).` : "Cannot reach the Hirelo API. Check that the backend is running and its CORS origin matches this page.");
    const apiError = new Error(message);
    apiError.response = error.response;
    apiError.status = error.response?.status;
    return Promise.reject(apiError);
  }
);
