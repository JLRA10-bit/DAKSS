
const { database } = require("../config/firebase-admin");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const DEFAULT_SEAT_STATUS = "many";

// ==========================================
// VALIDATE DATABASE KEY
// ==========================================

function isValidDatabaseKey(value) {
    return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        !/[.#$\/\[\]]/.test(value)
    );
}

// ==========================================
// CLONE DATABASE DATA
// ==========================================

function cloneDatabaseData(data) {
    return JSON.parse(JSON.stringify(data));
}

// ==========================================
// ROOT DATABASE TRANSACTION HELPER
// Uses the same approach as vehicle-controller.js
// ==========================================

async function runRootTransaction(updateFunction) {
    const snapshot = await database.ref().once("value");
    const initialData = snapshot.val();

    if (initialData === null) {
        throw new Error(
            "The Firebase root database is empty. Transaction was not started."
        );
    }

    console.log("Starting manual dispatch root database transaction.");

    let callbackCount = 0;

    const result = await database.ref().transaction((currentData) => {
        callbackCount++;

        console.log(
            `Manual dispatch transaction callback #${callbackCount}.`,
            "Current data is null:",
            currentData === null
        );

        const transactionData =
            currentData === null ? initialData : currentData;

        try {
            return updateFunction(transactionData);
        } catch (error) {
            console.error(
                "Manual dispatch transaction callback error:",
                error
            );

            throw error;
        }
    }, undefined, false);

    console.log(
        "Manual dispatch transaction finished.",
        "Committed:",
        result.committed,
        "Callbacks:",
        callbackCount
    );

    return result;
}

// ==========================================
// MANUAL VEHICLE DISPATCH
// ==========================================

async function manualDispatch(req, res) {
    try {
        const { uid, terminalId, reason } = req.body || {};

        // Validate vehicle UID.
        if (!isValidDatabaseKey(uid)) {
            return res.status(400).json({
                success: false,
                message: "A valid vehicle RFID UID is required."
            });
        }

        const cleanUID = uid.trim();

        // Validate terminal.
        if (!VALID_TERMINALS.includes(terminalId)) {
            return res.status(400).json({
                success: false,
                message: "A valid terminal ID is required."
            });
        }

        // Validate dispatch reason.
        if (
            typeof reason !== "string" ||
            !reason.trim() ||
            reason.trim().length > 500
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "A dispatch reason is required and must not exceed 500 characters."
            });
        }

        // Verify authenticated staff UID.
        if (
            typeof req.user?.uid !== "string" ||
            !req.user.uid.trim()
        ) {
            return res.status(401).json({
                success: false,
                message: "An authenticated staff account is required."
            });
        }

        const recordedBy = req.user.uid;
        const cleanReason = reason.trim();

        const destinationTerminal =
            terminalId === "terminalA"
                ? "terminalB"
                : "terminalA";

        const direction =
            terminalId === "terminalA"
                ? "terminalA_to_terminalB"
                : "terminalB_to_terminalA";

        // Generate Firebase keys before the transaction.
        const incomingKey = database
            .ref(`incoming/${destinationTerminal}`)
            .push().key;

        const logKey = database.ref("logs").push().key;
        const tripKey = database.ref("logs").push().key;

        if (!incomingKey || !logKey || !tripKey) {
            return res.status(500).json({
                success: false,
                message: "Unable to generate dispatch records."
            });
        }

        const now = Date.now();

        let rejectionMessage =
            "Manual dispatch could not be completed.";

        let rejectionStatus = 400;

        // ==========================================
        // ROOT DATABASE TRANSACTION
        // ==========================================

        const result = await runRootTransaction((currentData) => {
            const data = cloneDatabaseData(currentData);

            data.vehicles = data.vehicles || {};

            const vehicle = data.vehicles[cleanUID];

            if (!vehicle) {
                rejectionMessage = "Vehicle is not registered.";
                rejectionStatus = 404;
                return;
            }

            if (vehicle.active !== true) {
                rejectionMessage = "Vehicle is inactive.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.status === "out_of_service") {
                rejectionMessage = "Vehicle is out of service.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.status !== "at_terminal") {
                rejectionMessage =
                    "Only vehicles currently at a terminal can be manually dispatched.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.currentTerminalId !== terminalId) {
                rejectionMessage =
                    "Vehicle is not currently at the selected terminal.";
                rejectionStatus = 400;
                return;
            }

            const travelMinutes = Number(
                data.settings?.travelTimeMinutes?.[direction]
            );

            if (
                !Number.isFinite(travelMinutes) ||
                travelMinutes <= 0
            ) {
                rejectionMessage =
                    "Travel duration is not configured correctly.";
                rejectionStatus = 400;
                return;
            }

            // Initialize required database collections.
            data.queue = data.queue || {};
            data.incoming = data.incoming || {};
            data.logs = data.logs || {};
            data.publicVehicles = data.publicVehicles || {};

            data.queue[terminalId] =
                data.queue[terminalId] || {};

            data.incoming[destinationTerminal] =
                data.incoming[destinationTerminal] || {};

            // Remove the vehicle from its current queue.
            for (const [queueKey, queueRecord] of Object.entries(
                data.queue[terminalId]
            )) {
                if (queueRecord && queueRecord.uid === cleanUID) {
                    delete data.queue[terminalId][queueKey];
                }
            }

            // Create the destination incoming record.
            const expectedArrival =
                now + travelMinutes * 60 * 1000;

            data.incoming[destinationTerminal][incomingKey] = {
                uid: cleanUID,
                plate: vehicle.plate,
                route: vehicle.route,
                fromTerminal: terminalId,
                destinationTerminal,
                departureTime: now,
                expectedArrival,
                estimatedTravelTimeMinutes: travelMinutes,
                status: "incoming",
                actualArrival: null
            };

            // Update the vehicle record.
            vehicle.activeTripId = tripKey;
            vehicle.status = "in_transit";
            vehicle.currentTerminalId = null;
            vehicle.destinationTerminalId = destinationTerminal;

            // Preserve lastTap for RFID duplicate-scan protection.

            // Synchronize public vehicle information.
            data.publicVehicles[cleanUID] = {
                plate: vehicle.plate,
                type: vehicle.type,
                route: vehicle.route,
                seatStatus: vehicle.seatStatus || DEFAULT_SEAT_STATUS,
                status: "in_transit",
                currentTerminalId: null,
                destinationTerminalId: destinationTerminal,
                lastUpdated: now
            };

            // Create manual dispatch audit log.
            data.logs[logKey] = {
                uid: cleanUID,
                plate: vehicle.plate,
                terminalId,
                type: "departure",
                tripId: vehicle.activeTripId,
                driverUID: vehicle.driver || null,
                timestamp: now,
                method: "manual",
                recordedBy,
                reason: cleanReason
            };

            return data;
        });

        // ==========================================
        // CHECK TRANSACTION RESULT
        // ==========================================

        if (!result.committed) {
            return res.status(rejectionStatus).json({
                success: false,
                message: rejectionMessage
            });
        }

        // Read the committed vehicle data for the response.
        const committedData = result.snapshot.val();
        const committedVehicle =
            committedData?.vehicles?.[cleanUID];

        const committedIncoming =
            committedData?.incoming?.[destinationTerminal]?.[incomingKey];

        return res.status(200).json({
            success: true,
            message: "Vehicle manually dispatched successfully.",
            event: {
                uid: cleanUID,
                plate: committedVehicle?.plate || "",
                fromTerminal: terminalId,
                destinationTerminal,
                expectedArrival: committedIncoming?.expectedArrival || null,
                estimatedTravelTimeMinutes:
                    committedIncoming?.estimatedTravelTimeMinutes || null
            }
        });

    } catch (error) {
        console.error("Manual dispatch error:", error);

        return res.status(500).json({
            success: false,
            message:
                "An error occurred while manually dispatching the vehicle."
        });
    }
}

// ==========================================
// EXPORT CONTROLLER
// ==========================================

module.exports = {
    manualDispatch
};
