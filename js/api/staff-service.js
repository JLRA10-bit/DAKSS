
import { apiGet, apiPost, apiPatch, apiDelete } from "./api-client.js";

// ==========================================
// DAKSS STAFF API SERVICE
// ==========================================

// Get all staff members (Admin only)
export async function getAllStaff() {
    return await apiGet("/api/staff");
}

// Create a staff account (Admin only)
export async function createStaffAccount(staffData) {
    return await apiPost("/api/staff", staffData);
}

// Activate or deactivate a staff account (Admin only)
export async function updateStaffStatus(uid, status) {
    if (!uid) {
        throw new Error("Staff UID is required.");
    }

    return await apiPatch(
        `/api/staff/${encodeURIComponent(uid)}/status`,
        { status }
    );
}

// Permanently delete a staff account (Admin only)
export async function deleteStaffAccount(uid) {
    if (!uid) {
        throw new Error("Staff UID is required.");
    }

    return await apiDelete(
        `/api/staff/${encodeURIComponent(uid)}`
    );
}
