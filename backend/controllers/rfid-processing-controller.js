
const { database } = require("../config/firebase-admin");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const DEFAULT_DUPLICATE_TAP_SECONDS = 5;
const DEFAULT_SEAT_STATUS = "many";
const QR_PREFIX = "DAKSS:VEHICLE:";

// ==========================================
// DATABASE OBJECT HELPERS
// ==========================================

function isValidObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

function ensureObject(parent, key) {
    if (!isValidObject(parent[key])) {
        parent[key] = {};
    }

    return parent[key];
}

// ==========================================
// VALIDATE RFID UID
// ==========================================

function validateRFIDUID(uid) {
    if (typeof uid !== "string" || !uid.trim()) {
        return {
            valid: false,
            message: "A valid RFID UID is required."
        };
    }

    const normalizedUID = uid.trim();

    if (/[.#$\/\[\]]/.test(normalizedUID)) {
        return {
            valid: false,
            message: "Invalid RFID UID."
        };
    }

    return {
        valid: true,
        uid: normalizedUID
    };
}

// ==========================================
// DETERMINE WHY A SCAN CANNOT BE PROCESSED
// ==========================================

function getRejectionMessage(data, uid, terminalId) {
    if (!isValidObject(data) || !isValidObject(data.vehicles)) {
        return "Database vehicle records are unavailable.";
    }

    const vehicle = data.vehicles[uid];

    if (!vehicle) {
        return "Vehicle is not registered.";
    }

    if (vehicle.active !== true) {
        return "Vehicle is inactive.";
    }

    if (vehicle.status === "out_of_service") {
        return "Vehicle is out of service.";
    }

    const now = Date.now();

    const configuredDuplicateSeconds = Number(
        data.settings?.duplicateTapSeconds
    );

    const duplicateSeconds =
        Number.isFinite(configuredDuplicateSeconds) &&
        configuredDuplicateSeconds > 0
            ? configuredDuplicateSeconds
            : DEFAULT_DUPLICATE_TAP_SECONDS;

    const lastTap = Number(vehicle.lastTap || 0);

    if (
        lastTap > 0 &&
        now - lastTap < duplicateSeconds * 1000
    ) {
        return "Duplicate scan. Please wait before scanning again.";
    }

    const direction =
        terminalId === "terminalA"
            ? "terminalA_to_terminalB"
            : "terminalB_to_terminalA";

    if (vehicle.status === "at_terminal") {
        if (vehicle.currentTerminalId !== terminalId) {
            return "Vehicle is not currently at this terminal.";
        }

        const travelMinutes = Number(
            data.settings?.travelTimeMinutes?.[direction]
        );

        if (
            !Number.isFinite(travelMinutes) ||
            travelMinutes <= 0
        ) {
            return "Travel duration is not configured correctly.";
        }

        return null;
    }

    if (vehicle.status === "in_transit") {
        if (vehicle.destinationTerminalId !== terminalId) {
            return "Vehicle has not arrived at this terminal yet.";
        }

        const incomingRecords =
            isValidObject(data.incoming?.[terminalId])
                ? data.incoming[terminalId]
                : {};

        const matchingEntries = Object.values(incomingRecords).filter(
            (record) =>
                record &&
                record.uid === uid &&
                record.status === "incoming"
        );

        if (matchingEntries.length === 0) {
            return "Active incoming vehicle record was not found.";
        }

        if (matchingEntries.length > 1) {
            return "Multiple active incoming records were found for this vehicle. Please check the records.";
        }

        return null;
    }

    return "Vehicle has an invalid operational status.";
}

// ==========================================
// SHARED RFID / QR TRANSACTION PROCESSOR
// ==========================================

async function processVehicleScanInternal(
    uid,
    terminalId,
    options = {}
) {
    const method = options.method || "rfid";
    const recordedBy = options.recordedBy || "SYSTEM";

    // 1. Validate and normalize vehicle UID.

    const uidValidation = validateRFIDUID(uid);

    if (!uidValidation.valid) {
        return {
            success: false,
            message: uidValidation.message
        };
    }

    uid = uidValidation.uid;

    // 2. Validate terminal.

    if (!VALID_TERMINALS.includes(terminalId)) {
        return {
            success: false,
            message: "Invalid terminal ID."
        };
    }

    // 3. Determine destination and travel direction.

    const otherTerminal =
        terminalId === "terminalA"
            ? "terminalB"
            : "terminalA";

    const direction =
        terminalId === "terminalA"
            ? "terminalA_to_terminalB"
            : "terminalB_to_terminalA";

    // 4. Read existing database before starting transaction.

    console.log(`Reading Firebase database before ${method} transaction...`);

    const initialSnapshot = await database.ref().once("value");
    const initialData = initialSnapshot.val();

    console.log(
        "INITIAL DATABASE ROOT:",
        initialData ? Object.keys(initialData) : null
    );

    console.log(
        "INITIAL VEHICLES EXISTS:",
        !!initialData?.vehicles
    );

    if (
        !isValidObject(initialData) ||
        !isValidObject(initialData.vehicles)
    ) {
        return {
            success: false,
            message: "Database vehicle records are unavailable."
        };
    }

    // 5. Generate stable Firebase keys before the transaction.

    const queueKey = database.ref(`queue/${terminalId}`).push().key;

    const incomingKey = database.ref(
        `incoming/${otherTerminal}`
    ).push().key;

    const logKey = database.ref("logs").push().key;
    const tripKey = database.ref("logs").push().key;

    if (!queueKey || !incomingKey || !logKey || !tripKey) {
        throw new Error("Unable to generate Firebase record keys.");
    }

    // ==========================================
    // 6. TRANSACTION ON THE DATABASE ROOT
    // ==========================================

    console.log(`Starting ${method} database transaction...`);
    console.log("Vehicle UID:", uid);
    console.log("Terminal:", terminalId);
    console.log("Destination:", otherTerminal);
    console.log("Method:", method);

    const transaction = await database.ref().transaction(
        (currentData) => {
            if (currentData === null) {
                console.log(
                    "TRANSACTION INITIAL VALUE IS NULL. USING PRE-READ DATABASE DATA."
                );

                return initialData;
            }

            console.log(
                "TRANSACTION ROOT:",
                isValidObject(currentData)
                    ? Object.keys(currentData)
                    : null
            );

            if (
                !isValidObject(currentData) ||
                !isValidObject(currentData.vehicles)
            ) {
                return;
            }

            // Work on a fresh copy for every transaction attempt.

            const data = JSON.parse(JSON.stringify(currentData));

            const vehicle = data.vehicles[uid];

            if (!isValidObject(vehicle)) {
                return;
            }

            if (vehicle.active !== true) {
                return;
            }

            if (vehicle.status === "out_of_service") {
                return;
            }

            const now = Date.now();

            // Check duplicate scan window.

            const configuredDuplicateSeconds = Number(
                data.settings?.duplicateTapSeconds
            );

            const duplicateSeconds =
                Number.isFinite(configuredDuplicateSeconds) &&
                configuredDuplicateSeconds > 0
                    ? configuredDuplicateSeconds
                    : DEFAULT_DUPLICATE_TAP_SECONDS;

            const lastTap = Number(vehicle.lastTap || 0);

            if (
                lastTap > 0 &&
                now - lastTap < duplicateSeconds * 1000
            ) {
                return;
            }

            let eventType;
            let travelMinutes;

            // ==========================================
            // 7. SAFELY INITIALIZE DATABASE COLLECTIONS
            // ==========================================

            const queue = ensureObject(data, "queue");
            const incoming = ensureObject(data, "incoming");

            ensureObject(data, "logs");
            ensureObject(data, "publicVehicles");

            const originQueue = ensureObject(queue, terminalId);
            const destinationQueue = originQueue;

            ensureObject(queue, otherTerminal);

            const destinationIncoming = ensureObject(
                incoming,
                otherTerminal
            );

            ensureObject(incoming, terminalId);

            // ==========================================
            // 8. DEPARTURE PROCESSING
            // ==========================================

            if (vehicle.status === "at_terminal") {
                if (vehicle.currentTerminalId !== terminalId) {
                    return;
                }

                travelMinutes = Number(
                    data.settings?.travelTimeMinutes?.[direction]
                );

                if (
                    !Number.isFinite(travelMinutes) ||
                    travelMinutes <= 0
                ) {
                    return;
                }

                eventType = "departure";
                vehicle.activeTripId = tripKey;

                const expectedArrival =
                    now + travelMinutes * 60 * 1000;

                // Remove vehicle from its current terminal queue.

                for (const [key, record] of Object.entries(originQueue)) {
                    if (record && record.uid === uid) {
                        delete originQueue[key];
                    }
                }

                // Create incoming record at the destination terminal.

                destinationIncoming[incomingKey] = {
                    uid,
                    plate: vehicle.plate,
                    route: vehicle.route,
                    fromTerminal: terminalId,
                    destinationTerminal: otherTerminal,
                    departureTime: now,
                    expectedArrival,
                    estimatedTravelTimeMinutes: travelMinutes,
                    status: "incoming",
                    actualArrival: null
                };

                // Update vehicle status.

                vehicle.status = "in_transit";
                vehicle.currentTerminalId = null;
                vehicle.destinationTerminalId = otherTerminal;

            // ==========================================
            // 9. ARRIVAL PROCESSING
            // ==========================================

            } else if (vehicle.status === "in_transit") {
                if (vehicle.destinationTerminalId !== terminalId) {
                    return;
                }

                eventType = "arrival";
                if (!vehicle.activeTripId) return;

                // Find active incoming records for this vehicle.

                const incomingRecords = incoming[terminalId];

                const matchingEntries = Object.entries(incomingRecords)
                    .filter(
                        ([key, record]) =>
                            record &&
                            record.uid === uid &&
                            record.status === "incoming"
                    );

                if (matchingEntries.length === 0) {
                    return;
                }

                if (matchingEntries.length > 1) {
                    return;
                }

                const [activeIncomingKey] = matchingEntries[0];

                // Complete incoming record.

                incoming[terminalId][activeIncomingKey].status =
                    "completed";

                incoming[terminalId][activeIncomingKey].actualArrival =
                    now;

                // Calculate the next queue number.

                const activeRecords = Object.values(
                    destinationQueue
                ).filter(Boolean);

                const highestQueueNumber = activeRecords.reduce(
                    (highest, record) =>
                        Math.max(
                            highest,
                            Number(record.queueNumber) || 0
                        ),
                    0
                );

                const queueNumber =
                    activeRecords.length === 0
                        ? 1
                        : highestQueueNumber + 1;

                // Add vehicle to the destination terminal queue.

                destinationQueue[queueKey] = {
                    uid,
                    plate: vehicle.plate,
                    route: vehicle.route,
                    arrivalTime: now,
                    queueNumber,
                    seatStatus: vehicle.seatStatus || DEFAULT_SEAT_STATUS
                };

                // Update vehicle status.

                vehicle.status = "at_terminal";
                vehicle.currentTerminalId = terminalId;
                vehicle.destinationTerminalId = null;

            } else {
                return;
            }

            // ==========================================
            // 10. UPDATE LAST SCAN
            // ==========================================

            vehicle.lastTap = now;

            // ==========================================
            // 11. SYNCHRONIZE PUBLIC VEHICLE INFORMATION
            // ==========================================

            data.publicVehicles[uid] = {
                plate: vehicle.plate,
                type: vehicle.type,
                route: vehicle.route,
                seatStatus: vehicle.seatStatus || DEFAULT_SEAT_STATUS,
                status:
                    eventType === "departure"
                        ? "in_transit"
                        : "at_terminal",
                currentTerminalId:
                    eventType === "departure"
                        ? null
                        : terminalId,
                destinationTerminalId:
                    eventType === "departure"
                        ? otherTerminal
                        : null,
                lastUpdated: now
            };

            // ==========================================
            // 12. CREATE EVENT LOG
            // ==========================================

            data.logs[logKey] = {
                uid,
                plate: vehicle.plate,
                terminalId,
                type: eventType,
                tripId: vehicle.activeTripId,
                driverUID: vehicle.driver || null,
                timestamp: now,
                method,
                recordedBy
            };
            if (eventType === "arrival") vehicle.activeTripId = null;

            // Commit all related database changes together.

            return data;
        },
        undefined,
        false
    );

    // ==========================================
    // 13. CHECK TRANSACTION RESULT
    // ==========================================

    console.log("TRANSACTION COMMITTED:", transaction.committed);

    if (!transaction.committed) {
        // Read latest database state to determine rejection reason.

        const latestSnapshot = await database.ref().once("value");
        const latestData = latestSnapshot.val();

        const rejectionMessage = getRejectionMessage(
            latestData,
            uid,
            terminalId
        );

        return {
            success: false,
            message:
                rejectionMessage ||
                `${method.toUpperCase()} processing could not be completed. Please try scanning again.`
        };
    }

    // ==========================================
    // 14. VERIFY COMMITTED VEHICLE
    // ==========================================

    const committedData = transaction.snapshot.val();

    const committedVehicle = committedData?.vehicles?.[uid];

    if (!committedVehicle) {
        throw new Error(
            "Scan transaction committed, but the vehicle record could not be retrieved."
        );
    }

    const eventType =
        committedVehicle.status === "in_transit"
            ? "departure"
            : committedVehicle.status === "at_terminal"
                ? "arrival"
                : null;

    if (!eventType) {
        throw new Error(
            "Scan transaction committed with an unexpected vehicle status."
        );
    }

    const processedEvent = {
        type: eventType,
        uid,
        terminalId,
        plate: committedVehicle.plate,
        method
    };

    return {
        success: true,
        message: `Vehicle ${eventType} processed successfully.`,
        event: processedEvent
    };
}

// ==========================================
// RFID SCAN PROCESSING
// ==========================================

async function processRFIDScan(uid, terminalId) {
    return processVehicleScanInternal(uid, terminalId, {
        method: "rfid",
        recordedBy: "SYSTEM"
    });
}

// ==========================================
// QR SCAN PROCESSING
// ==========================================

async function processQRScan(qrCodeValue, staffUID, authorizedTerminalId = null) {
    // 1. Validate QR payload.

    if (
        typeof qrCodeValue !== "string" ||
        !qrCodeValue.trim()
    ) {
        return {
            success: false,
            message: "QR code value is required."
        };
    }

    const normalizedQRValue = qrCodeValue.trim();

    if (!normalizedQRValue.startsWith(QR_PREFIX)) {
        return {
            success: false,
            message: "Invalid DAKSS vehicle QR code."
        };
    }

    const qrCodeId = normalizedQRValue.slice(QR_PREFIX.length);

    if (
        !qrCodeId ||
        qrCodeId.length > 128 ||
        /[.#$\/\[\]]/.test(qrCodeId)
    ) {
        return {
            success: false,
            message: "Invalid vehicle QR code ID."
        };
    }

    // 2. Validate authenticated staff identity.

    if (typeof staffUID !== "string" || !staffUID.trim()) {
        return {
            success: false,
            message: "Authenticated staff account is required."
        };
    }

    // 3. Read the staff record from Firebase.

    const staffSnapshot = await database
        .ref(`staff/${staffUID}`)
        .once("value");

    const staff = staffSnapshot.val();

    if (!isValidObject(staff)) {
        return {
            success: false,
            message: "Staff record was not found."
        };
    }

    if (staff.status !== "active") {
        return {
            success: false,
            message: "Your staff account is inactive."
        };
    }

    if (!["Admin", "Operator"].includes(staff.role)) {
        return {
            success: false,
            message: "Only Admins and Operators can process QR scans."
        };
    }

    // 4. Resolve the terminal from the authenticated scanning session.
    // Operators are always restricted to their assigned terminal.
    // Admin terminal selection is trusted only after the session controller
    // has verified the active session belongs to this authenticated account.

    let terminalId;

    if (staff.role === "Operator") {
        terminalId = staff.terminalId;

        if (!VALID_TERMINALS.includes(terminalId)) {
            return {
                success: false,
                message: "Your staff account does not have a valid assigned terminal."
            };
        }

        if (authorizedTerminalId && authorizedTerminalId !== terminalId) {
            return {
                success: false,
                message: "Your scanning session does not match your assigned terminal."
            };
        }
    } else if (staff.role === "Admin") {
        terminalId = authorizedTerminalId;

        if (!VALID_TERMINALS.includes(terminalId)) {
            return {
                success: false,
                message: "A valid Admin scanning session and terminal selection are required."
            };
        }
    } else {
        return {
            success: false,
            message: "Only Admins and Operators can process QR scans."
        };
    }

    // 5. Find the existing vehicle using its QR code ID.

    const vehiclesSnapshot = await database
        .ref("vehicles")
        .once("value");

    const vehicles = vehiclesSnapshot.val();

    if (!isValidObject(vehicles)) {
        return {
            success: false,
            message: "Vehicle records are unavailable."
        };
    }

    const matchingVehicles = Object.entries(vehicles).filter(
        ([uid, vehicle]) =>
            isValidObject(vehicle) &&
            vehicle.qrCodeId === qrCodeId
    );

    if (matchingVehicles.length === 0) {
        return {
            success: false,
            message: "This QR code is not assigned to a registered vehicle."
        };
    }

    if (matchingVehicles.length > 1) {
        return {
            success: false,
            message: "This QR code is assigned to multiple vehicles. Please contact the Administrator."
        };
    }

    const [vehicleUID] = matchingVehicles[0];

    // 6. Process through the same transaction as RFID.

    return processVehicleScanInternal(
        vehicleUID,
        terminalId,
        {
            method: "qr",
            recordedBy: staffUID
        }
    );
}

// ==========================================
// RFID EXPRESS API CONTROLLER
// ==========================================

async function processRFIDRequest(req, res) {
    try {
        const { uid, terminalId } = req.body;

        const result = await processRFIDScan(uid, terminalId);

        if (!result.success) {
            return res.status(400).json(result);
        }

        return res.status(200).json(result);

    } catch (error) {
        console.error("RFID processing error:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while processing the RFID scan."
        });
    }
}

// ==========================================
// QR EXPRESS API CONTROLLER
// ==========================================

async function processQRRequest(req, res) {
    let sessionRef = null;

    try {
        const { qrCodeValue, sessionId } = req.body || {};
        const staffUID = req.user?.uid;

        if (typeof sessionId !== "string" || !/^[a-f0-9]{64}$/.test(sessionId)) {
            return res.status(400).json({
                success: false,
                message: "A valid laptop scanning session is required."
            });
        }

        sessionRef = database.ref(`qrScanSessions/${sessionId}`);
        const sessionSnapshot = await sessionRef.once("value");
        const session = sessionSnapshot.val();

        if (!isValidObject(session)) {
            return res.status(404).json({
                success: false,
                message: "Laptop scanning session was not found."
            });
        }

        if (session.ownerUid !== staffUID) {
            return res.status(403).json({
                success: false,
                message: "This phone is not authorized for the laptop scanning session."
            });
        }

        if (session.status !== "waiting" || session.expiresAt <= Date.now()) {
            return res.status(403).json({
                success: false,
                message: "The laptop scanning session has expired or ended."
            });
        }

        if (session.phoneConnected !== true) {
            return res.status(403).json({
                success: false,
                message: "Connect this phone to the laptop session before scanning."
            });
        }

        const result = await processQRScan(
            qrCodeValue,
            staffUID,
            session.terminalId
        );

        // Publish both successful and rejected scans for the laptop display.
        await sessionRef.update({
            lastResult: {
                ...result,
                scannedAt: Date.now()
            }
        });

        if (!result.success) {
            return res.status(400).json(result);
        }

        return res.status(200).json(result);

    } catch (error) {
        console.error("QR processing error:", error);

        if (sessionRef) {
            try {
                await sessionRef.update({
                    lastResult: {
                        success: false,
                        message: "An error occurred while processing the QR scan.",
                        scannedAt: Date.now()
                    }
                });
            } catch (sessionError) {
                console.error("Unable to publish QR scan failure:", sessionError);
            }
        }

        return res.status(500).json({
            success: false,
            message: "An error occurred while processing the QR scan."
        });
    }
}

// ==========================================
// EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
    processRFIDScan,
    processRFIDRequest,
    processQRScan,
    processQRRequest
};
