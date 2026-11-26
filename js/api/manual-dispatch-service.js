
import { apiPost } from "./api-client.js";

// ==========================================
// DAKSS MANUAL DISPATCH SERVICE
// ==========================================

export async function manualDispatch(vehicleUID, terminalId, reason) {

    if (!vehicleUID || !vehicleUID.trim()) {
        throw new Error("Vehicle RFID UID is required.");
    }

    if (!["terminalA", "terminalB"].includes(terminalId)) {
        throw new Error("Please select a valid terminal.");
    }

    if (!reason || !reason.trim()) {
        throw new Error("A dispatch reason is required.");
    }

    if (reason.trim().length > 500) {
        throw new Error("Dispatch reason cannot exceed 500 characters.");
    }

    return await apiPost("/api/manual-dispatch", {
        uid: vehicleUID.trim(),
        terminalId,
        reason: reason.trim()
    });
}
