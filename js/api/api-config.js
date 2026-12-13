
/*
 * DAKSS SHARED BACKEND CONFIGURATION
 *
 * "online" = Render backend
 * "local"  = Your laptop's backup backend
 */

const BACKEND_MODE = "online";

const BACKEND_URLS = {
    online: "https://dakss-1.onrender.com",
    local: "http://localhost:3000"
};

const selectedBackend = BACKEND_URLS[BACKEND_MODE];

if (!selectedBackend) {
    throw new Error(
        `DAKSS backend URL is not configured for mode: ${BACKEND_MODE}`
    );
}

window.DAKSS_API_BASE_URL = selectedBackend.replace(/\/+$/, "");

console.log(
    `DAKSS backend mode: ${BACKEND_MODE}`,
    window.DAKSS_API_BASE_URL
);
