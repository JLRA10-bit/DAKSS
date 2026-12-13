
import {
    apiGet,
    apiPost,
    apiPut,
    apiPatch
} from "./api-client.js";

// ==========================================
// DAKSS VEHICLE SERVICE
// Admin vehicle management API functions
// ==========================================

// GET ALL VEHICLES
export async function getVehicles() {
    const result = await apiGet("/api/vehicles");

    return result.vehicles || {};
}

// REGISTER VEHICLE
export async function registerVehicle(vehicleData) {
    return await apiPost(
        "/api/vehicles",
        vehicleData
    );
}

// ASSIGN / RETRIEVE VEHICLE QR CODE
export async function assignVehicleQRCode(cardUID) {
    if (!cardUID) {
        throw new Error("RFID card UID is required.");
    }

    return await apiPost(
        `/api/vehicles/${encodeURIComponent(cardUID)}/qr`,
        {}
    );
}

// UPDATE VEHICLE
export async function updateVehicle(cardUID, vehicleData) {
    if (!cardUID) {
        throw new Error("RFID card UID is required.");
    }

    return await apiPut(
        `/api/vehicles/${encodeURIComponent(cardUID)}`,
        vehicleData
    );
}

// DEACTIVATE VEHICLE
export async function deactivateVehicle(cardUID) {
    if (!cardUID) {
        throw new Error("RFID card UID is required.");
    }

    return await apiPatch(
        `/api/vehicles/${encodeURIComponent(cardUID)}/deactivate`,
        {}
    );
}
