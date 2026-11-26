
import { auth } from "../firebase/firebase-config.js";

// ==========================================
// DAKSS SHARED API CLIENT
// ==========================================

const API_BASE_URL = "http://localhost:3000";

// ==========================================
// MAIN API REQUEST FUNCTION
// ==========================================

export async function apiRequest(endpoint, options = {}) {
    const {
        method = "GET",
        body = undefined,
        authRequired = true
    } = options;

    const headers = {};

    if (authRequired) {
        const user = auth.currentUser;

        if (!user) {
            throw new Error("You must log in first.");
        }

        const idToken = await user.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
    }

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    let response;

    try {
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
            "Cannot connect to DAKSS backend. Check whether the server is running."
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
