
const { database } = require("../config/firebase-admin");

// ==========================================
// GET VEHICLES ASSIGNED TO LOGGED-IN DRIVER
// ==========================================

async function getMyAssignedVehicles(req, res) {
    try {
        const driverUID = req.user?.uid;

        if (
            typeof driverUID !== "string" ||
            !driverUID.trim()
        ) {
            return res.status(401).json({
                success: false,
                message: "Authenticated Driver account is required."
            });
        }

        const snapshot = await database.ref("vehicles").once("value");
        const allVehicles = snapshot.val() || {};

        const assignedVehicles = {};

        for (const [uid, vehicle] of Object.entries(allVehicles)) {
            if (
                vehicle &&
                vehicle.driver === driverUID &&
                vehicle.active === true
            ) {
                assignedVehicles[uid] = {
                    plate: vehicle.plate || "",
                    type: vehicle.type || "",
                    route: vehicle.route || "",
                    capacity: vehicle.capacity || 0,
                    status: vehicle.status || "unknown",
                    currentTerminalId:
                        vehicle.currentTerminalId ?? null,
                    destinationTerminalId:
                        vehicle.destinationTerminalId ?? null,
                    seatStatus: vehicle.seatStatus || "unknown",
                    active: vehicle.active
                };
            }
        }

        return res.status(200).json({
            success: true,
            message: assignedVehicles
                ? "Assigned vehicles retrieved successfully."
                : "No assigned vehicles found.",
            vehicles: assignedVehicles,
            count: Object.keys(assignedVehicles).length
        });

    } catch (error) {
        console.error("Get assigned vehicles error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve your assigned vehicles."
        });
    }
}

module.exports = {
    getMyAssignedVehicles
};
