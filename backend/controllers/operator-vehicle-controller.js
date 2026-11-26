
const { database } = require("../config/firebase-admin");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const VALID_SEAT_STATUSES = ["many", "few", "full"];

function isValidDatabaseKey(value) {
    return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        !/[.#$[\]/]/.test(value)
    );
}

function cloneDatabaseData(data) {
    return JSON.parse(JSON.stringify(data));
}

async function updateOperatorSeatStatus(req, res) {
    try {
        const { plate, seatStatus } = req.body || {};

        if (typeof plate !== "string" || !plate.trim()) {
            return res.status(400).json({
                success: false,
                message: "A vehicle plate number is required."
            });
        }

        if (!VALID_SEAT_STATUSES.includes(seatStatus)) {
            return res.status(400).json({
                success: false,
                message: "Seat status must be many, few, or full."
            });
        }

        if (
            typeof req.user?.uid !== "string" ||
            !req.user.uid.trim()
        ) {
            return res.status(401).json({
                success: false,
                message: "An authenticated staff account is required."
            });
        }

        const cleanPlate = plate.trim().toUpperCase();
        const now = Date.now();
        const logKey = database.ref("logs").push().key;

        let rejectionMessage = "Vehicle record is unavailable.";
        let rejectionStatus = 400;
        let updatedVehicle = null;

        const snapshot = await database.ref().once("value");
        const initialData = snapshot.val();

        if (!initialData) {
            return res.status(500).json({
                success: false,
                message: "The database is unavailable."
            });
        }

        const result = await database.ref().transaction((currentData) => {
            const sourceData = currentData || initialData;
            const data = cloneDatabaseData(sourceData);

            data.vehicles = data.vehicles || {};
            data.publicVehicles = data.publicVehicles || {};
            data.queue = data.queue || {};
            data.logs = data.logs || {};

            const matchingVehicle = Object.entries(data.vehicles).find(
                ([, vehicle]) =>
                    vehicle &&
                    String(vehicle.plate || "").toUpperCase() === cleanPlate
            );

            if (!matchingVehicle) {
                rejectionMessage = "Vehicle not found.";
                rejectionStatus = 404;
                return;
            }

            const [cardUID, vehicle] = matchingVehicle;

            if (!isValidDatabaseKey(cardUID)) {
                rejectionMessage = "Vehicle record has an invalid RFID identifier.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.active !== true || vehicle.status === "out_of_service") {
                rejectionMessage = "Inactive vehicles cannot have their seat status updated.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.status !== "at_terminal") {
                rejectionMessage = "Seat status can only be updated while the vehicle is at a terminal.";
                rejectionStatus = 400;
                return;
            }

            const previousSeatStatus = vehicle.seatStatus || null;

            vehicle.seatStatus = seatStatus;

            const publicVehicle = data.publicVehicles[cardUID] || {
                plate: vehicle.plate || "",
                type: vehicle.type || "",
                route: vehicle.route || "",
                status: vehicle.status,
                currentTerminalId: vehicle.currentTerminalId || null,
                destinationTerminalId: vehicle.destinationTerminalId || null
            };

            publicVehicle.seatStatus = seatStatus;
            publicVehicle.lastUpdated = now;

            data.publicVehicles[cardUID] = publicVehicle;

            let queueUpdated = false;

            for (const terminalId of VALID_TERMINALS) {
                const terminalQueue = data.queue[terminalId] || {};

                for (const queueRecord of Object.values(terminalQueue)) {
                    if (queueRecord && queueRecord.uid === cardUID) {
                        queueRecord.seatStatus = seatStatus;
                        queueUpdated = true;
                    }
                }
            }

            data.logs[logKey] = {
                uid: cardUID,
                plate: vehicle.plate || cleanPlate,
                terminalId: vehicle.currentTerminalId || null,
                type: "seat_status_update",
                timestamp: now,
                method: "manual",
                recordedBy: req.user.uid,
                previousSeatStatus,
                seatStatus
            };

            updatedVehicle = {
                plate: vehicle.plate || cleanPlate,
                seatStatus,
                terminalId: vehicle.currentTerminalId || null,
                queueUpdated
            };

            return data;
        }, undefined, false);

        if (!result.committed || !updatedVehicle) {
            return res.status(rejectionStatus).json({
                success: false,
                message: rejectionMessage
            });
        }

        return res.status(200).json({
            success: true,
            message: "Vehicle seat status updated successfully.",
            vehicle: updatedVehicle
        });

    } catch (error) {
        console.error("Operator seat status update error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while updating vehicle seat status."
        });
    }
}

module.exports = {
    updateOperatorSeatStatus
};
