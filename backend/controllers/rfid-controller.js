
const { database } = require("../config/firebase-admin");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const DEFAULT_DUPLICATE_TAP_SECONDS = 5;

// ==========================================
// VALIDATE RFID SCAN REQUEST
// ==========================================

async function validateRFIDScan(uid, terminalId) {

    // 1. Validate and normalize RFID UID.
    if (typeof uid !== "string" || !uid.trim()) {
        return {
            valid: false,
            message: "A valid RFID UID is required."
        };
    }

    uid = uid.trim();

    // Firebase Realtime Database does not allow these characters in keys.
    if (/[.#$\/\[\]]/.test(uid)) {
        return {
            valid: false,
            message: "Invalid RFID UID."
        };
    }

    // 2. Validate terminal ID.
    if (!VALID_TERMINALS.includes(terminalId)) {
        return {
            valid: false,
            message: "Invalid terminal ID."
        };
    }

    // 3. Find registered vehicle.
    const vehicleRef = database.ref(`vehicles/${uid}`);
    const snapshot = await vehicleRef.once("value");

    if (!snapshot.exists()) {
        return {
            valid: false,
            message: "Vehicle is not registered."
        };
    }

    const vehicle = snapshot.val();

    // 4. Check whether vehicle is active.
    if (vehicle.active !== true) {
        return {
            valid: false,
            message: "Vehicle is inactive."
        };
    }

    // 5. Check vehicle operational status.
    if (vehicle.status === "out_of_service") {
        return {
            valid: false,
            message: "Vehicle is out of service."
        };
    }

    // 6. Read the configured duplicate tap window.
    const settingsSnapshot = await database
        .ref("settings/duplicateTapSeconds")
        .once("value");

    const configuredDuplicateSeconds = Number(
        settingsSnapshot.val()
    );

    const duplicateSeconds =
        Number.isFinite(configuredDuplicateSeconds) &&
        configuredDuplicateSeconds > 0
            ? configuredDuplicateSeconds
            : DEFAULT_DUPLICATE_TAP_SECONDS;

    // 7. Check duplicate RFID tap.
    const now = Date.now();
    const lastTap = Number(vehicle.lastTap || 0);
    const duplicateWindow = duplicateSeconds * 1000;

    if (
        lastTap > 0 &&
        now - lastTap < duplicateWindow
    ) {
        return {
            valid: false,
            message: "Duplicate RFID scan. Please wait before scanning again."
        };
    }

    // 8. Determine arrival or departure.
    let eventType;

    if (vehicle.status === "at_terminal") {

        if (vehicle.currentTerminalId !== terminalId) {
            return {
                valid: false,
                message: "Vehicle is not currently at this terminal."
            };
        }

        eventType = "departure";

    } else if (vehicle.status === "in_transit") {

        if (vehicle.destinationTerminalId !== terminalId) {
            return {
                valid: false,
                message: "Vehicle has not arrived at this terminal yet."
            };
        }

        eventType = "arrival";

    } else {
        return {
            valid: false,
            message: "Vehicle has an invalid operational status."
        };
    }

    // 9. Return validated scan information.
    return {
        valid: true,
        message: "RFID scan validated successfully.",
        uid,
        terminalId,
        eventType,
        vehicle
    };
}

// ==========================================
// RFID VALIDATION API CONTROLLER
// ==========================================

async function validateRFIDRequest(req, res) {

    try {

        const { uid, terminalId } = req.body;

        const result = await validateRFIDScan(uid, terminalId);

        if (!result.valid) {
            return res.status(400).json({
                success: false,
                message: result.message
            });
        }

        return res.status(200).json({
            success: true,
            message: result.message,
            scan: {
                uid: result.uid,
                terminalId: result.terminalId,
                eventType: result.eventType
            }
        });

    } catch (error) {

        console.error("RFID validation error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while validating the RFID scan."
        });

    }
}

// ==========================================
// EXPORT FUNCTIONS
// ==========================================

module.exports = {
    validateRFIDScan,
    validateRFIDRequest
};
