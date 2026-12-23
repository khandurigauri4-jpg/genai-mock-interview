// API endpoint configuration.
// Local development uses the Express backend on port 5050.
// Before deployment, replace the production URL with your Render backend URL.

window.API_BASE_URL = window.API_BASE_URL || (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
        ? "http://localhost:5050"
        : "https://genai-mock-interview.onrender.com"
);