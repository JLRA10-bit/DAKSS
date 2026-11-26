
const { database } = require("../config/firebase-admin");

// Allowed announcement types and terminal targets.
const VALID_TYPES = ["delay", "cancel", "info"];
const VALID_TERMINALS = ["terminalA", "terminalB", "both"];

// ==========================================
// CREATE ANNOUNCEMENT
// ==========================================

async function createAnnouncement(req, res) {
    try {
        const { message, type, terminalId } = req.body;

        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Announcement message is required."
            });
        }

        if (!VALID_TYPES.includes(type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement type."
            });
        }

        if (!VALID_TERMINALS.includes(terminalId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid terminal ID."
            });
        }

        const announcementRef = database.ref("announcements").push();

        const announcement = {
            message: message.trim(),
            type,
            terminalId,
            timestamp: Date.now(),
            createdBy: req.user.uid,
            active: true
        };

        await announcementRef.set(announcement);

        return res.status(201).json({
            success: true,
            message: "Announcement created successfully.",
            announcementId: announcementRef.key,
            announcement
        });

    } catch (error) {
        console.error("Create announcement error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create announcement."
        });
    }
}

// ==========================================
// UPDATE ANNOUNCEMENT
// ==========================================

async function updateAnnouncement(req, res) {
    try {
        const { announcementId } = req.params;
        const { message, type, terminalId } = req.body;

        const announcementRef = database.ref(
            `announcements/${announcementId}`
        );

        const snapshot = await announcementRef.once("value");

        if (!snapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found."
            });
        }

        const updates = {};

        if (message !== undefined) {
            if (typeof message !== "string" || !message.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Announcement message cannot be empty."
                });
            }

            updates.message = message.trim();
        }

        if (type !== undefined) {
            if (!VALID_TYPES.includes(type)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid announcement type."
                });
            }

            updates.type = type;
        }

        if (terminalId !== undefined) {
            if (!VALID_TERMINALS.includes(terminalId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid terminal ID."
                });
            }

            updates.terminalId = terminalId;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields were provided for updating."
            });
        }

        updates.lastUpdated = Date.now();
        updates.updatedBy = req.user.uid;

        await announcementRef.update(updates);

        const updatedSnapshot = await announcementRef.once("value");

        return res.status(200).json({
            success: true,
            message: "Announcement updated successfully.",
            announcement: updatedSnapshot.val()
        });

    } catch (error) {
        console.error("Update announcement error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update announcement."
        });
    }
}

// ==========================================
// DEACTIVATE ANNOUNCEMENT
// ==========================================

async function deactivateAnnouncement(req, res) {
    try {
        const { announcementId } = req.params;

        const announcementRef = database.ref(
            `announcements/${announcementId}`
        );

        const snapshot = await announcementRef.once("value");

        if (!snapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found."
            });
        }

        await announcementRef.update({
            active: false,
            lastUpdated: Date.now(),
            updatedBy: req.user.uid
        });

        return res.status(200).json({
            success: true,
            message: "Announcement deactivated successfully."
        });

    } catch (error) {
        console.error("Deactivate announcement error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to deactivate announcement."
        });
    }
}

// ==========================================
// EXPORT FUNCTIONS
// ==========================================

module.exports = {
    createAnnouncement,
    updateAnnouncement,
    deactivateAnnouncement
};
