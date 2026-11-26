
const { database } = require("../config/firebase-admin");

const VALID_DIRECTIONS = [
    "terminalA_to_terminalB",
    "terminalB_to_terminalA"
];

// ==========================================
// GET ALL SYSTEM SETTINGS
// ==========================================

async function getSettings(req, res) {
    try {
        const snapshot = await database.ref("settings").once("value");

        return res.status(200).json({
            success: true,
            settings: snapshot.val() || {}
        });

    } catch (error) {
        console.error("Get settings error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve system settings."
        });
    }
}

// ==========================================
// UPDATE TRAVEL DURATION
// ==========================================

async function updateTravelTime(req, res) {
    try {
        const { direction } = req.params;
        const { minutes } = req.body;

        if (!VALID_DIRECTIONS.includes(direction)) {
            return res.status(400).json({
                success: false,
                message: "Invalid travel direction."
            });
        }

        const travelMinutes = Number(minutes);

        if (
            minutes === null ||
            minutes === undefined ||
            minutes === "" ||
            !Number.isFinite(travelMinutes) ||
            travelMinutes <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Travel duration must be a valid positive number."
            });
        }

        await database.ref(
            `settings/travelTimeMinutes/${direction}`
        ).set(travelMinutes);

        return res.status(200).json({
            success: true,
            message: "Travel duration updated successfully.",
            direction,
            minutes: travelMinutes,
            updatedBy: req.user.uid,
            lastUpdated: Date.now()
        });

    } catch (error) {
        console.error("Update travel duration error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update travel duration."
        });
    }
}

// ==========================================
// UPDATE DUPLICATE TAP WINDOW
// ==========================================

async function updateDuplicateTapSeconds(req, res) {
    try {
        const { seconds } = req.body;

        const duplicateSeconds = Number(seconds);

        if (
            seconds === null ||
            seconds === undefined ||
            seconds === "" ||
            !Number.isFinite(duplicateSeconds) ||
            duplicateSeconds <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Duplicate tap duration must be a valid positive number."
            });
        }

        await database.ref("settings/duplicateTapSeconds").set(
            duplicateSeconds
        );

        return res.status(200).json({
            success: true,
            message: "Duplicate tap protection updated successfully.",
            duplicateTapSeconds: duplicateSeconds,
            updatedBy: req.user.uid,
            lastUpdated: Date.now()
        });

    } catch (error) {
        console.error("Update duplicate tap settings error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update duplicate tap protection."
        });
    }
}

// ==========================================
// EXPORT FUNCTIONS
// ==========================================

module.exports = {
    getSettings,
    updateTravelTime,
    updateDuplicateTapSeconds
};
