
const { database } = require("../config/firebase-admin");

// ==========================================
// GET ALL PUBLIC VEHICLES
// ==========================================

async function getPublicVehicles(req, res) {
    try {
        const snapshot = await database.ref("publicVehicles").once("value");

        const records = snapshot.val() || {};

        // Remove RFID UID keys from the public response.
        const publicVehicles = Object.values(records).map(vehicle => ({
            plate: vehicle.plate || null,
            type: vehicle.type || null,
            route: vehicle.route || null,
            capacity: vehicle.capacity ?? null,
            status: vehicle.status || null,
            currentTerminalId: vehicle.currentTerminalId || null,
            destinationTerminalId: vehicle.destinationTerminalId || null,
            seatStatus: vehicle.seatStatus || null,
            lastUpdated: vehicle.lastUpdated || null
        }));

        return res.status(200).json({
            success: true,
            vehicles: publicVehicles
        });

    } catch (error) {
        console.error("Get public vehicles error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve public vehicle information."
        });
    }
}

// ==========================================
// GET QUEUE BY TERMINAL
// ==========================================

async function getPublicQueue(req, res) {
    try {
        const { terminalId } = req.params;

        if (!["terminalA", "terminalB"].includes(terminalId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid terminal ID."
            });
        }

        const snapshot = await database
            .ref(`queue/${terminalId}`)
            .once("value");

        const records = snapshot.val() || {};

        const publicQueue = {};

        for (const [recordId, record] of Object.entries(records)) {
            publicQueue[recordId] = {
                plate: record.plate || null,
                route: record.route || null,
                queueNumber: record.queueNumber ?? null,
                arrivalTime: record.arrivalTime ?? null,
                seatStatus: record.seatStatus || null
            };
        }

        return res.status(200).json({
            success: true,
            terminalId,
            queue: publicQueue
        });

    } catch (error) {
        console.error("Get public queue error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve queue information."
        });
    }
}

// ==========================================
// GET INCOMING VEHICLES BY TERMINAL
// ==========================================

async function getPublicIncoming(req, res) {
    try {
        const { terminalId } = req.params;

        if (!["terminalA", "terminalB"].includes(terminalId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid terminal ID."
            });
        }

        const snapshot = await database
            .ref(`incoming/${terminalId}`)
            .once("value");

        const records = snapshot.val() || {};

        const activeIncoming = {};

        for (const [recordId, record] of Object.entries(records)) {
            if (record.status === "incoming") {
                activeIncoming[recordId] = {
                    plate: record.plate || null,
                    route: record.route || null,
                    fromTerminal: record.fromTerminal || null,
                    destinationTerminal: record.destinationTerminal || null,
                    departureTime: record.departureTime ?? null,
                    expectedArrival: record.expectedArrival ?? null,
                    estimatedTravelTimeMinutes:
                        record.estimatedTravelTimeMinutes ?? null,
                    status: record.status
                };
            }
        }

        return res.status(200).json({
            success: true,
            terminalId,
            incoming: activeIncoming
        });

    } catch (error) {
        console.error("Get public incoming error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve incoming vehicle information."
        });
    }
}

// ==========================================
// GET ACTIVE ANNOUNCEMENTS
// ==========================================

async function getPublicAnnouncements(req, res) {
    try {
        const snapshot = await database
            .ref("announcements")
            .once("value");

        const records = snapshot.val() || {};

        const activeAnnouncements = {};

        for (const [announcementId, announcement] of Object.entries(records)) {
            if (announcement.active === true) {
                activeAnnouncements[announcementId] = {
                    message: announcement.message || null,
                    type: announcement.type || null,
                    terminalId: announcement.terminalId || null,
                    timestamp: announcement.timestamp ?? null,
                    active: announcement.active
                };
            }
        }

        return res.status(200).json({
            success: true,
            announcements: activeAnnouncements
        });

    } catch (error) {
        console.error("Get public announcements error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve announcements."
        });
    }
}

// ==========================================
// EXPORT FUNCTIONS
// ==========================================

module.exports = {
    getPublicVehicles,
    getPublicQueue,
    getPublicIncoming,
    getPublicAnnouncements
};
