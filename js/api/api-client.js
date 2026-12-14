
import { auth } from "../firebase/firebase-config.js";

// ==========================================
// DAKSS SHARED API CLIENT
// ==========================================

// Default backend address
const DEFAULT_API_BASE_URL = "http://localhost:3000";

// Read the selected backend address from browser configuration.
// Each laptop can select Render or the local backup server.
function getApiBaseUrl() {
    const configuredUrl = window.DAKSS_API_BASE_URL;

    const baseUrl = configuredUrl || DEFAULT_API_BASE_URL;

    return baseUrl.replace(/\/+$/, "");
}

// ==========================================
// MAIN API REQUEST FUNCTION
// ==========================================

export async function apiRequest(endpoint, options = {}) {
    const {
        method = "GET",
        body = undefined,
        authRequired = true,
        authOptional = false
    } = options;

    const headers = {};

    if (authRequired || authOptional) {
        const user = auth.currentUser;

        if (!user && authRequired) {
            throw new Error("You must log in first.");
        }

        if (user) {
            const idToken = await user.getIdToken();
            headers.Authorization = `Bearer ${idToken}`;
        }
    }

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    let response;

    try {
        const API_BASE_URL = getApiBaseUrl();

        response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method,
            headers,
            body: body !== undefined
                ? JSON.stringify(body)
                : undefined
        });

    } catch (error) {
        console.error("DAKSS API connection error:", error);

        throw new Error(
            "Cannot connect to DAKSS backend. Check whether the server is running and whether the selected backend address is correct."
        );
    }

    let result;

    try {
        const responseText = await response.text();
        result = responseText ? JSON.parse(responseText) : null;

    } catch {
        throw new Error(
            `Backend returned an invalid response. HTTP ${response.status}.`
        );
    }

    if (!response.ok) {
        const error = new Error(
            result?.message || `API request failed. HTTP ${response.status}.`
        );

        error.status = response.status;
        error.data = result;

        throw error;
    }

    return result;
}

// ==========================================
// CONVENIENCE FUNCTIONS
// ==========================================

export function apiGet(endpoint, options = {}) {
    return apiRequest(endpoint, {
        ...options,
        method: "GET"
    });
}

export function apiPost(endpoint, body, options = {}) {
    return apiRequest(endpoint, {
        ...options,
        method: "POST",
        body
    });
}

export function apiPatch(endpoint, body, options = {}) {
    return apiRequest(endpoint, {
        ...options,
        method: "PATCH",
        body
    });
}

export function apiPut(endpoint, body, options = {}) {
    return apiRequest(endpoint, {
        ...options,
        method: "PUT",
        body
    });
}

export function apiDelete(endpoint, options = {}) {
    return apiRequest(endpoint, {
        ...options,
        method: "DELETE"
    });
}
