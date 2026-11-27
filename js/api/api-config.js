
/*
 * DAKSS SHARED BACKEND CONFIGURATION
 *
 * Change BACKEND_MODE when switching between:
 * "online" = Render backend
 * "local"  = Your laptop's backup backend
 */

const BACKEND_MODE = "local";

// Replace these values after Render deployment.
const BACKEND_URLS = {
    online: "",
    local: "http://localhost:3000"
};

const selectedBackend = BACKEND_URLS[BACKEND_MODE];

if (!selectedBackend) {
    throw new Error(
        `DAKSS backend URL is not configured for mode: ${BACKEND_MODE}`
    );
}

// Remove trailing slash to avoid duplicate slashes in API requests.
window.DAKSS_API_BASE_URL = selectedBackend.replace(/\/+$/, "");

console.log(
    `DAKSS backend mode: ${BACKEND_MODE}`,
    window.DAKSS_API_BASE_URL
);
