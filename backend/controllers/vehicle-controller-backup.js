
const { database } = require("../config/firebase-admin");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const VALID_SEAT_STATUSES = ["many", "few", "full"];

// ==========================================
// REGISTER VEHICLE
// ==========================================

async function registerVehicle(vehicleData) {
    try {
        const {
            cardUID,
            plate,
            type,
            route,
            capacity,
            driver,
            terminalId,
            seatStatus
        } = vehicleData;

        if (
            typeof cardUID !== "string" || !cardUID.trim() ||
            typeof plate !== "string" || !plate.trim() ||
            typeof type !== "string" || !type.trim() ||
            typeof route !== "string" || !route.trim()
        ) {
            return {
                success: false,
                message: "Card UID, plate, type, and route are required."
            };
        }

        if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
            return {
                success: false,
                message: "Vehicle capacity must be a positive whole number."
            };
        }

        if (!VALID_TERMINALS.includes(terminalId)) {
            return {
                success: false,
                message: "Please select a valid initial terminal."
            };
        }

        if (!VALID_SEAT_STATUSES.includes(seatStatus)) {
            return {
                success: false,
                message: "Seat status must be many, few, or full."
            };
        }

        const cleanUID = cardUID.trim();
        const cleanPlate = plate.trim().toUpperCase();
        const cleanType = type.trim();
        const cleanRoute = route.trim();
        const vehicleCapacity = Number(capacity);
        const assignedDriver = driver || null;
        const now = Date.now();

        const queueKey = database.ref(`queue/${terminalId}`).push().key;
        const logKey = database.ref("logs").push().key;

        let rejectionMessage = "Vehicle registration failed.";
        let registeredQueueNumber = null;

        if (assignedDriver) {
            const driverSnapshot = await database
                .ref(`staff/${assignedDriver}`)
                .once("value");

            if (!driverSnapshot.exists()) {
                return {
                    success: false,
                    message: "The selected driver account does not exist."
                };
            }

            const driverProfile = driverSnapshot.val();

            if (
                driverProfile.role !== "Driver" ||
                driverProfile.status !== "active"
            ) {
                return {
                    success: false,
                    message: "The assigned account must be an active Driver."
                };
            }
        }

        const databaseSnapshot = await database.ref().once("value");

        console.log("DATABASE READ CHECK:", {
            exists: databaseSnapshot.exists(),
            children: databaseSnapshot.numChildren()
        });

        const result = await database.ref().transaction((currentData) => {
            console.log("TRANSACTION DATA CHECK:", currentData);

            if (!currentData) {
                return currentData;
            }

            const data = JSON.parse(JSON.stringify(currentData));

            if (data.vehicles?.[cleanUID]) {
                rejectionMessage = "This RFID card UID is already registered.";
                return;
            }

            const existingVehicles = Object.values(data.vehicles || {});

            const duplicatePlate = existingVehicles.some(
                vehicle =>
                    String(vehicle.plate || "").toUpperCase() === cleanPlate
            );

            if (duplicatePlate) {
                rejectionMessage = "This vehicle plate number is already registered.";
                return;
            }

            data.vehicles = data.vehicles || {};
            data.publicVehicles = data.publicVehicles || {};
            data.queue = data.queue || {};
            data.queue[terminalId] = data.queue[terminalId] || {};
            data.logs = data.logs || {};

            const activeQueue = Object.values(data.queue[terminalId]);

            const highestQueueNumber = activeQueue.reduce(
                (highest, record) =>
                    Math.max(highest, Number(record.queueNumber) || 0),
                0
            );

            const queueNumber = highestQueueNumber + 1;
            registeredQueueNumber = queueNumber;

            data.vehicles[cleanUID] = {
                plate: cleanPlate,
                type: cleanType,
                route: cleanRoute,
                capacity: vehicleCapacity,
                driver: assignedDriver,
                status: "at_terminal",
                currentTerminalId: terminalId,
                destinationTerminalId: null,
                seatStatus,
                lastTap: 0,
                active: true
            };

            data.publicVehicles[cleanUID] = {
                plate: cleanPlate,
                type: cleanType,
                route: cleanRoute,
                seatStatus,
                status: "at_terminal",
                currentTerminalId: terminalId,
                destinationTerminalId: null,
                lastUpdated: now
            };

            data.queue[terminalId][queueKey] = {
                uid: cleanUID,
                plate: cleanPlate,
                route: cleanRoute,
                arrivalTime: now,
                queueNumber,
                seatStatus
            };

            data.logs[logKey] = {
                uid: cleanUID,
                plate: cleanPlate,
                terminalId,
                type: "registration",
                timestamp: now,
                method: "manual",
                recordedBy: "Admin"
            };

            return data;
        });

        if (!result.committed) {
            return {
                success: false,
                message: rejectionMessage
            };
        }

        return {
            success: true,
            message: "Vehicle registered and added to the terminal queue successfully.",
            vehicle: {
                uid: cleanUID,
                plate: cleanPlate,
                terminalId,
                queueNumber: registeredQueueNumber
            }
        };

    } catch (error) {
        console.error("Vehicle registration error:", error);

        return {
            success: false,
            message: "An error occurred while registering the vehicle."
        };
    }
}

// ==========================================
// REGISTER VEHICLE API HANDLER
// ==========================================

async function registerVehicleRequest(req, res) {
    const result = await registerVehicle(req.body);

    if (!result.success) {
        return res.status(400).json(result);
    }

    return res.status(201).json(result);
}

// ==========================================
// UPDATE VEHICLE
// ==========================================

async function updateVehicle(req, res) {
    try {
        const cardUID = req.params.cardUID;

        const {
            plate,
            type,
            route,
            capacity,
            driver,
            seatStatus
        } = req.body;

        if (
            typeof plate !== "string" || !plate.trim() ||
            typeof type !== "string" || !type.trim() ||
            typeof route !== "string" || !route.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Plate, vehicle type, and route are required."
            });
        }

        if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Vehicle capacity must be a positive whole number."
            });
        }

        if (!VALID_SEAT_STATUSES.includes(seatStatus)) {
            return res.status(400).json({
                success: false,
                message: "Seat status must be many, few, or full."
            });
        }

        const cleanPlate = plate.trim().toUpperCase();
        const cleanType = type.trim();
        const cleanRoute = route.trim();
        const vehicleCapacity = Number(capacity);
        const assignedDriver = driver || null;

        const vehicleSnapshot = await database
            .ref(`vehicles/${cardUID}`)
            .once("value");

        if (!vehicleSnapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Vehicle not found."
            });
        }

        const existingVehicle = vehicleSnapshot.val();

        if (existingVehicle.active !== true) {
            return res.status(400).json({
                success: false,
                message: "Inactive vehicles cannot be edited."
            });
        }

        const vehiclesSnapshot = await database.ref("vehicles").once("value");
        const vehicles = vehiclesSnapshot.val() || {};

        const duplicatePlate = Object.entries(vehicles).some(
            ([uid, vehicle]) =>
                uid !== cardUID &&
                String(vehicle.plate || "").toUpperCase() === cleanPlate
        );

        if (duplicatePlate) {
            return res.status(400).json({
                success: false,
                message: "This vehicle plate number is already registered."
            });
        }

        if (assignedDriver) {
            const driverSnapshot = await database
                .ref(`staff/${assignedDriver}`)
                .once("value");

            if (!driverSnapshot.exists()) {
                return res.status(400).json({
                    success: false,
                    message: "The selected driver account does not exist."
                });
            }

            const driverProfile = driverSnapshot.val();

            if (
                driverProfile.role !== "Driver" ||
                driverProfile.status !== "active"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "The assigned account must be an active Driver."
                });
            }
        }

        const now = Date.now();
        const updates = {};

        updates[`vehicles/${cardUID}/plate`] = cleanPlate;
        updates[`vehicles/${cardUID}/type`] = cleanType;
        updates[`vehicles/${cardUID}/route`] = cleanRoute;
        updates[`vehicles/${cardUID}/capacity`] = vehicleCapacity;
        updates[`vehicles/${cardUID}/driver`] = assignedDriver;
        updates[`vehicles/${cardUID}/seatStatus`] = seatStatus;

        updates[`publicVehicles/${cardUID}/plate`] = cleanPlate;
        updates[`publicVehicles/${cardUID}/type`] = cleanType;
        updates[`publicVehicles/${cardUID}/route`] = cleanRoute;
        updates[`publicVehicles/${cardUID}/seatStatus`] = seatStatus;
        updates[`publicVehicles/${cardUID}/lastUpdated`] = now;

        // Synchronize matching queue records.
        const queueSnapshot = await database.ref("queue").once("value");
        const queues = queueSnapshot.val() || {};

        for (const terminalId of VALID_TERMINALS) {
            const terminalQueue = queues[terminalId] || {};

            for (const [queueKey, queueRecord] of Object.entries(terminalQueue)) {
                if (queueRecord.uid === cardUID) {
                    updates[`queue/${terminalId}/${queueKey}/plate`] = cleanPlate;
                    updates[`queue/${terminalId}/${queueKey}/route`] = cleanRoute;
                    updates[`queue/${terminalId}/${queueKey}/seatStatus`] = seatStatus;
                }
            }
        }

        await database.ref().update(updates);

        return res.status(200).json({
            success: true,
            message: "Vehicle information and related queue records updated successfully.",
            vehicle: {
                uid: cardUID,
                plate: cleanPlate,
                type: cleanType,
                route: cleanRoute,
                capacity: vehicleCapacity,
                driver: assignedDriver,
                seatStatus
            }
        });

    } catch (error) {
        console.error("Update vehicle error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while updating the vehicle."
        });
    }
}

// ==========================================
// DEACTIVATE VEHICLE
// ==========================================

async function deactivateVehicle(req, res) {
    try {
        const cardUID = req.params.cardUID;

        if (!cardUID || !cardUID.trim()) {
            return res.status(400).json({
                success: false,
                message: "A valid RFID card UID is required."
            });
        }

        // Find vehicle.
        const vehicleSnapshot = await database
            .ref(`vehicles/${cardUID}`)
            .once("value");

        if (!vehicleSnapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Vehicle not found."
            });
        }

        const vehicle = vehicleSnapshot.val();

        if (vehicle.active !== true) {
            return res.status(400).json({
                success: false,
                message: "This vehicle is already inactive."
            });
        }

        // A vehicle in transit cannot be deactivated.
        if (vehicle.status === "in_transit") {
            return res.status(400).json({
                success: false,
                message: "A vehicle in transit cannot be deactivated."
            });
        }

        const now = Date.now();
        const updates = {};

        // Update private vehicle record.
        updates[`vehicles/${cardUID}/active`] = false;
        updates[`vehicles/${cardUID}/status`] = "out_of_service";
        updates[`vehicles/${cardUID}/destinationTerminalId`] = null;

        // Update public vehicle record.
        updates[`publicVehicles/${cardUID}/status`] = "out_of_service";
        updates[`publicVehicles/${cardUID}/destinationTerminalId`] = null;
        updates[`publicVehicles/${cardUID}/lastUpdated`] = now;

        // Find and remove the vehicle from both terminal queues.
        const queueSnapshot = await database.ref("queue").once("value");
        const queues = queueSnapshot.val() || {};

        for (const terminalId of VALID_TERMINALS) {
            const terminalQueue = queues[terminalId] || {};

            for (const [queueKey, queueRecord] of Object.entries(terminalQueue)) {
                if (queueRecord.uid === cardUID) {
                    updates[`queue/${terminalId}/${queueKey}`] = null;
                }
            }
        }

        // Create deactivation log.
        const logKey = database.ref("logs").push().key;

        updates[`logs/${logKey}`] = {
            uid: cardUID,
            plate: vehicle.plate || "",
            type: "deactivation",
            timestamp: now,
            method: "manual",
            recordedBy: "Admin"
        };

        // Apply all changes in one multi-location update.
        await database.ref().update(updates);

        return res.status(200).json({
            success: true,
            message: "Vehicle deactivated successfully and removed from active queues.",
            vehicle: {
                uid: cardUID,
                plate: vehicle.plate,
                active: false,
                status: "out_of_service"
            }
        });

    } catch (error) {
        console.error("Deactivate vehicle error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while deactivating the vehicle."
        });
    }
}

// ==========================================
// EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
    registerVehicle,
    registerVehicleRequest,
    updateVehicle,
    deactivateVehicle
};
