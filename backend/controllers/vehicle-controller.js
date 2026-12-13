
const { database } = require("../config/firebase-admin");
const crypto = require("crypto");
const QRCode = require("qrcode");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const VALID_SEAT_STATUSES = ["many", "few", "full"];

function isValidDatabaseKey(value) {
    return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        !/[.#$\/\[\]]/.test(value)
    );
}

function cloneDatabaseData(data) {
    return JSON.parse(JSON.stringify(data));
}

// ==========================================
// ROOT DATABASE TRANSACTION HELPER
// ==========================================

async function runRootTransaction(updateFunction) {
    const snapshot = await database.ref().once("value");
    const initialData = snapshot.val();

    if (initialData === null) {
        throw new Error(
            "The Firebase root database is empty. Transaction was not started."
        );
    }

    console.log("Starting vehicle root database transaction.");

    let callbackCount = 0;

    const result = await database.ref().transaction((currentData) => {
        callbackCount++;

        console.log(
            `Vehicle transaction callback #${callbackCount}.`,
            "Current data is null:",
            currentData === null
        );

        const transactionData =
            currentData === null ? initialData : currentData;

        try {
            return updateFunction(transactionData);
        } catch (error) {
            console.error(
                "Vehicle transaction callback error:",
                error
            );

            throw error;
        }
    }, undefined, false);

    console.log(
        "Vehicle transaction finished.",
        "Committed:",
        result.committed,
        "Callbacks:",
        callbackCount
    );

    return result;
}

// ==========================================
// REGISTER VEHICLE
// ==========================================

async function registerVehicle(vehicleData, recordedBy) {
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
        } = vehicleData || {};

        if (
            typeof cardUID !== "string" ||
            !cardUID.trim() ||
            typeof plate !== "string" ||
            !plate.trim() ||
            typeof type !== "string" ||
            !type.trim() ||
            typeof route !== "string" ||
            !route.trim()
        ) {
            return {
                success: false,
                message: "Card UID, plate, type, and route are required."
            };
        }

        const cleanUID = cardUID.trim();

        if (!isValidDatabaseKey(cleanUID)) {
            return {
                success: false,
                message: "The RFID card UID contains invalid characters."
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

        if (typeof recordedBy !== "string" || !recordedBy.trim()) {
            return {
                success: false,
                message: "An authenticated staff account is required."
            };
        }

        const cleanPlate = plate.trim().toUpperCase();
        const cleanType = type.trim();
        const cleanRoute = route.trim();
        const vehicleCapacity = Number(capacity);

        const assignedDriver =
            typeof driver === "string" && driver.trim()
                ? driver.trim()
                : null;

        const now = Date.now();

        const queueKey = database.ref(`queue/${terminalId}`).push().key;
        const logKey = database.ref("logs").push().key;

        let rejectionMessage =
            "Database records are unavailable.";
        let registeredQueueNumber = null;

        const result = await runRootTransaction((currentData) => {
            const data = cloneDatabaseData(currentData);

            data.vehicles = data.vehicles || {};
            data.staff = data.staff || {};

            if (data.vehicles[cleanUID]) {
                rejectionMessage = "This RFID card UID is already registered.";
                return;
            }

            const existingVehicles = Object.values(data.vehicles);

            const duplicatePlate = existingVehicles.some(
                vehicle =>
                    vehicle &&
                    String(vehicle.plate || "").toUpperCase() === cleanPlate
            );

            if (duplicatePlate) {
                rejectionMessage =
                    "This vehicle plate number is already registered.";
                return;
            }

            if (assignedDriver) {
                const driverProfile = data.staff[assignedDriver];

                if (!driverProfile) {
                    rejectionMessage =
                        "The selected driver account does not exist.";
                    return;
                }

                if (
                    driverProfile.role !== "Driver" ||
                    driverProfile.status !== "active"
                ) {
                    rejectionMessage =
                        "The assigned account must be an active Driver.";
                    return;
                }
            }

            data.publicVehicles = data.publicVehicles || {};
            data.queue = data.queue || {};
            data.queue[terminalId] = data.queue[terminalId] || {};
            data.logs = data.logs || {};

            const activeQueue = Object.values(data.queue[terminalId]);

            const highestQueueNumber = activeQueue.reduce(
                (highest, record) =>
                    Math.max(
                        highest,
                        Number(record?.queueNumber) || 0
                    ),
                0
            );

            // Queue numbering resets to 1 when the queue is empty.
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
                recordedBy: recordedBy.trim()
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
            message:
                "Vehicle registered and added to the terminal queue successfully.",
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
    const result = await registerVehicle(
        req.body,
        req.user?.uid
    );

    if (!result.success) {
        return res.status(400).json(result);
    }

    return res.status(201).json(result);
}

// ==========================================
// ASSIGN / RETRIEVE VEHICLE QR CODE
// ==========================================

async function assignVehicleQRCode(req, res) {
    try {
        const cardUID =
            typeof req.params.cardUID === "string"
                ? req.params.cardUID.trim()
                : "";

        if (!isValidDatabaseKey(cardUID)) {
            return res.status(400).json({
                success: false,
                message: "A valid RFID card UID is required."
            });
        }

        if (
            typeof req.user?.uid !== "string" ||
            !req.user.uid.trim()
        ) {
            return res.status(401).json({
                success: false,
                message: "An authenticated Admin account is required."
            });
        }

        // Generate a candidate identifier. An existing identifier
        // will be retained if this vehicle already has a QR code.
        const generatedId = crypto.randomUUID();

        let rejectionMessage = "Unable to assign a QR code.";
        let rejectionStatus = 400;
        let assignedQRCodeId = null;
        let assignedPlate = "";

        const result = await runRootTransaction((currentData) => {
            const data = cloneDatabaseData(currentData);

            data.vehicles = data.vehicles || {};

            const vehicle = data.vehicles[cardUID];

            if (!vehicle) {
                rejectionMessage = "Vehicle not found.";
                rejectionStatus = 404;
                return;
            }

            if (vehicle.active !== true) {
                rejectionMessage =
                    "A QR code cannot be assigned to an inactive vehicle.";
                rejectionStatus = 400;
                return;
            }

            // Keep an existing QR identifier instead of generating
            // a different one every time the Admin opens this feature.
            if (
                typeof vehicle.qrCodeId === "string" &&
                vehicle.qrCodeId.trim()
            ) {
                const existingId = vehicle.qrCodeId.trim();

                const usedByAnotherVehicle = Object.entries(data.vehicles)
                    .some(([uid, otherVehicle]) =>
                        uid !== cardUID &&
                        otherVehicle &&
                        otherVehicle.qrCodeId === existingId
                    );

                if (usedByAnotherVehicle) {
                    rejectionMessage =
                        "This QR identifier is already assigned to another vehicle. Please contact the system administrator.";
                    rejectionStatus = 409;
                    return;
                }

                assignedQRCodeId = existingId;
            } else {
                const generatedIdAlreadyUsed = Object.values(data.vehicles)
                    .some(otherVehicle =>
                        otherVehicle &&
                        otherVehicle.qrCodeId === generatedId
                    );

                if (generatedIdAlreadyUsed) {
                    rejectionMessage =
                        "A QR identifier collision occurred. Please try again.";
                    rejectionStatus = 409;
                    return;
                }

                vehicle.qrCodeId = generatedId;
                assignedQRCodeId = generatedId;
            }

            assignedPlate = vehicle.plate || "";

            return data;
        });

        if (!result.committed || !assignedQRCodeId) {
            return res.status(rejectionStatus).json({
                success: false,
                message: rejectionMessage
            });
        }

        // The QR contains an opaque identifier, not the RFID UID.
        const qrCodeValue = `DAKSS:VEHICLE:${assignedQRCodeId}`;

        const qrCodeDataUrl = await QRCode.toDataURL(qrCodeValue, {
            errorCorrectionLevel: "H",
            type: "image/png",
            width: 500,
            margin: 2
        });

        return res.status(200).json({
            success: true,
            message: "Vehicle QR code is ready.",
            vehicle: {
                uid: cardUID,
                plate: assignedPlate
            },
            qrCodeId: assignedQRCodeId,
            qrCodeValue,
            qrCodeDataUrl
        });

    } catch (error) {
        console.error("Vehicle QR assignment error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while assigning the vehicle QR code."
        });
    }
}

// ==========================================
// UPDATE VEHICLE
// ==========================================

async function updateVehicle(req, res) {
    try {
        const cardUID =
            typeof req.params.cardUID === "string"
                ? req.params.cardUID.trim()
                : "";

        const {
            plate,
            type,
            route,
            capacity,
            driver,
            seatStatus
        } = req.body || {};

        if (!isValidDatabaseKey(cardUID)) {
            return res.status(400).json({
                success: false,
                message: "A valid RFID card UID is required."
            });
        }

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

        const assignedDriver =
            typeof driver === "string" && driver.trim()
                ? driver.trim()
                : null;

        let rejectionMessage =
            "Database records are unavailable.";
        let rejectionStatus = 400;

        const now = Date.now();

        const result = await runRootTransaction((currentData) => {
            const data = cloneDatabaseData(currentData);

            data.vehicles = data.vehicles || {};

            const existingVehicle = data.vehicles[cardUID];

            if (!existingVehicle) {
                rejectionMessage = "Vehicle not found.";
                rejectionStatus = 404;
                return;
            }

            if (existingVehicle.active !== true) {
                rejectionMessage = "Inactive vehicles cannot be edited.";
                rejectionStatus = 400;
                return;
            }

            const duplicatePlate = Object.entries(data.vehicles).some(
                ([uid, vehicle]) =>
                    uid !== cardUID &&
                    vehicle &&
                    String(vehicle.plate || "").toUpperCase() === cleanPlate
            );

            if (duplicatePlate) {
                rejectionMessage =
                    "This vehicle plate number is already registered.";
                rejectionStatus = 400;
                return;
            }

            if (assignedDriver) {
                const driverProfile = data.staff?.[assignedDriver];

                if (!driverProfile) {
                    rejectionMessage =
                        "The selected driver account does not exist.";
                    rejectionStatus = 400;
                    return;
                }

                if (
                    driverProfile.role !== "Driver" ||
                    driverProfile.status !== "active"
                ) {
                    rejectionMessage =
                        "The assigned account must be an active Driver.";
                    rejectionStatus = 400;
                    return;
                }
            }

            data.publicVehicles = data.publicVehicles || {};
            data.queue = data.queue || {};

            existingVehicle.plate = cleanPlate;
            existingVehicle.type = cleanType;
            existingVehicle.route = cleanRoute;
            existingVehicle.capacity = vehicleCapacity;
            existingVehicle.driver = assignedDriver;
            existingVehicle.seatStatus = seatStatus;

            const publicVehicle =
                data.publicVehicles[cardUID] || {
                    status: existingVehicle.status,
                    currentTerminalId:
                        existingVehicle.currentTerminalId ?? null,
                    destinationTerminalId:
                        existingVehicle.destinationTerminalId ?? null
                };

            publicVehicle.plate = cleanPlate;
            publicVehicle.type = cleanType;
            publicVehicle.route = cleanRoute;
            publicVehicle.seatStatus = seatStatus;
            publicVehicle.lastUpdated = now;

            data.publicVehicles[cardUID] = publicVehicle;

            for (const terminalId of VALID_TERMINALS) {
                const terminalQueue = data.queue[terminalId] || {};

                for (const queueRecord of Object.values(terminalQueue)) {
                    if (queueRecord && queueRecord.uid === cardUID) {
                        queueRecord.plate = cleanPlate;
                        queueRecord.route = cleanRoute;
                        queueRecord.seatStatus = seatStatus;
                    }
                }
            }

            return data;
        });

        if (!result.committed) {
            return res.status(rejectionStatus).json({
                success: false,
                message: rejectionMessage
            });
        }

        return res.status(200).json({
            success: true,
            message:
                "Vehicle information and related queue records updated successfully.",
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
        const cardUID =
            typeof req.params.cardUID === "string"
                ? req.params.cardUID.trim()
                : "";

        if (!isValidDatabaseKey(cardUID)) {
            return res.status(400).json({
                success: false,
                message: "A valid RFID card UID is required."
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

        const now = Date.now();
        const logKey = database.ref("logs").push().key;

        let rejectionMessage =
            "Database records are unavailable.";
        let rejectionStatus = 400;
        let deactivatedPlate = "";

        const result = await runRootTransaction((currentData) => {
            const data = cloneDatabaseData(currentData);

            data.vehicles = data.vehicles || {};

            const vehicle = data.vehicles[cardUID];

            if (!vehicle) {
                rejectionMessage = "Vehicle not found.";
                rejectionStatus = 404;
                return;
            }

            if (vehicle.active !== true) {
                rejectionMessage = "This vehicle is already inactive.";
                rejectionStatus = 400;
                return;
            }

            if (vehicle.status === "in_transit") {
                rejectionMessage =
                    "A vehicle in transit cannot be deactivated.";
                rejectionStatus = 400;
                return;
            }

            deactivatedPlate = vehicle.plate || "";

            data.publicVehicles = data.publicVehicles || {};
            data.queue = data.queue || {};
            data.logs = data.logs || {};

            vehicle.active = false;
            vehicle.status = "out_of_service";
            vehicle.destinationTerminalId = null;

            const publicVehicle =
                data.publicVehicles[cardUID] || {
                    plate: vehicle.plate || "",
                    type: vehicle.type || "",
                    route: vehicle.route || "",
                    seatStatus: vehicle.seatStatus || "many",
                    currentTerminalId:
                        vehicle.currentTerminalId ?? null
                };

            publicVehicle.status = "out_of_service";
            publicVehicle.destinationTerminalId = null;
            publicVehicle.lastUpdated = now;

            data.publicVehicles[cardUID] = publicVehicle;

            for (const terminalId of VALID_TERMINALS) {
                const terminalQueue = data.queue[terminalId] || {};

                for (const [queueKey, queueRecord] of Object.entries(terminalQueue)) {
                    if (queueRecord && queueRecord.uid === cardUID) {
                        delete data.queue[terminalId][queueKey];
                    }
                }
            }

            data.logs[logKey] = {
                uid: cardUID,
                plate: deactivatedPlate,
                type: "deactivation",
                timestamp: now,
                method: "manual",
                recordedBy: req.user.uid
            };

            return data;
        });

        if (!result.committed) {
            return res.status(rejectionStatus).json({
                success: false,
                message: rejectionMessage
            });
        }

        return res.status(200).json({
            success: true,
            message:
                "Vehicle deactivated successfully and removed from active queues.",
            vehicle: {
                uid: cardUID,
                plate: deactivatedPlate,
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
    assignVehicleQRCode,
    updateVehicle,
    deactivateVehicle
};
