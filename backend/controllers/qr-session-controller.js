
const { randomBytes } = require("crypto");
const { database } = require("../config/firebase-admin");
const QRCode = require("qrcode");

const VALID_TERMINALS = ["terminalA", "terminalB"];
const SESSION_LIFETIME_MS = 10 * 60 * 1000;

function sendError(res, status, message) {
    return res.status(status).json({ success: false, message });
}

function isValidSessionId(value) {
    return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

async function createQRSession(req, res) {
    try {
        const staffSnapshot = await database.ref(`staff/${req.user.uid}`).once("value");
        const staff = staffSnapshot.val();

        if (!staff || staff.status !== "active") {
            return sendError(res, 403, "Active staff profile is required.");
        }

        let terminalId;

        if (staff.role === "Admin") {
            terminalId = req.body?.terminalId;
            if (!VALID_TERMINALS.includes(terminalId)) {
                return sendError(res, 400, "Admin must select Terminal A or Terminal B.");
            }
        } else if (staff.role === "Operator") {
            terminalId = staff.terminalId;
            if (!VALID_TERMINALS.includes(terminalId)) {
                return sendError(res, 403, "Your account does not have a valid assigned terminal.");
            }
        } else {
            return sendError(res, 403, "Only Admins and Operators can create QR scanning sessions.");
        }

        const sessionId = randomBytes(32).toString("hex");
        const now = Date.now();

        const session = {
            ownerUid: req.user.uid,
            ownerRole: staff.role,
            terminalId,
            status: "waiting",
            phoneConnected: false,
            createdAt: now,
            expiresAt: now + SESSION_LIFETIME_MS,
            lastResult: null
        };

        await database.ref(`qrScanSessions/${sessionId}`).set(session);

        const pairingURL = `${process.env.PUBLIC_APP_URL || "http://127.0.0.1:5500"}/qr-scanner.html?sessionId=${sessionId}`;

        const qrCodeDataUrl = await QRCode.toDataURL(pairingURL, {
            width: 280,
            margin: 2,
            errorCorrectionLevel: "H"
        });

        return res.status(201).json({
            success: true,
            message: "QR scanning session created.",
            sessionId,
            terminalId,
            expiresAt: session.expiresAt,
            qrCodeDataUrl
        });
    } catch (error) {
        console.error("Create QR session error:", error);
        return sendError(res, 500, "Unable to create a QR scanning session.");
    }
}

async function joinQRSession(req, res) {
    try {
        const { sessionId } = req.params;

        if (!isValidSessionId(sessionId)) {
            return sendError(res, 400, "Invalid pairing session.");
        }

        const sessionRef = database.ref(`qrScanSessions/${sessionId}`);
        let rejection = null;

        await sessionRef.transaction(current => {
            rejection = null;

            if (!current) {
                rejection = "Pairing session was not found.";
                return;
            }

            if (current.expiresAt <= Date.now() || current.status === "ended") {
                rejection = "Pairing session has expired or ended.";
                return;
            }

            if (current.ownerUid !== req.user.uid) {
                rejection = "Sign in on the phone using the same staff account as the laptop.";
                return;
            }

            if (current.phoneConnected === true) {
                rejection = "A phone is already connected to this session.";
                return;
            }

            return {
                ...current,
                phoneConnected: true,
                connectedAt: Date.now()
            };
        });

        if (rejection) {
            return sendError(res, 403, rejection);
        }

        const snapshot = await sessionRef.once("value");
        const session = snapshot.val();

        return res.status(200).json({
            success: true,
            message: "Phone connected. Ready to scan.",
            terminalId: session.terminalId,
            expiresAt: session.expiresAt
        });
    } catch (error) {
        console.error("Join QR session error:", error);
        return sendError(res, 500, "Unable to connect this phone to the scanning session.");
    }
}

async function endQRSession(req, res) {
    try {
        const { sessionId } = req.params;

        if (!isValidSessionId(sessionId)) {
            return sendError(res, 400, "Invalid pairing session.");
        }

        const sessionRef = database.ref(`qrScanSessions/${sessionId}`);
        const snapshot = await sessionRef.once("value");
        const session = snapshot.val();

        if (!session || session.ownerUid !== req.user.uid) {
            return sendError(res, 404, "Pairing session was not found.");
        }

        await sessionRef.update({
            status: "ended",
            phoneConnected: false,
            endedAt: Date.now()
        });

        return res.status(200).json({
            success: true,
            message: "QR scanning session ended."
        });
    } catch (error) {
        console.error("End QR session error:", error);
        return sendError(res, 500, "Unable to end the QR scanning session.");
    }
}

module.exports = {
    createQRSession,
    joinQRSession,
    endQRSession
};
