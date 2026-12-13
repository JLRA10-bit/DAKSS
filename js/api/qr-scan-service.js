
import { apiPost } from "./api-client.js";

// ==========================================
// PROCESS VEHICLE QR SCAN
// ==========================================

export async function processVehicleQRScan(qrCodeValue) {
    if (
        typeof qrCodeValue !== "string" ||
        !qrCodeValue.trim()
    ) {
        throw new Error("QR code value is required.");
    }

    return await apiPost("/api/operator-vehicles/qr-scan", {
        qrCodeValue: qrCodeValue.trim()
    });
}
