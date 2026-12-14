const { getAuth } = require("firebase-admin/auth");
const { database } = require("../config/firebase-admin");

async function verifyCommuter(req, res, next) {
    try {
        const header = req.headers.authorization || "";
        if (!header.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "Commuter sign-in is required." });
        }
        const token = header.slice(7);
        if (!token) return res.status(401).json({ success: false, message: "Commuter sign-in is required." });
        const decoded = await getAuth().verifyIdToken(token);
        const [staffSnapshot, commuterSnapshot] = await Promise.all([
            database.ref(`staff/${decoded.uid}`).once("value"),
            database.ref(`commuters/${decoded.uid}`).once("value")
        ]);
        if (staffSnapshot.exists()) {
            return res.status(403).json({ success: false, message: "This feature is for commuter accounts." });
        }
        if (!commuterSnapshot.exists() || commuterSnapshot.val()?.status !== "active") {
            return res.status(403).json({ success: false, message: "Active commuter profile not found." });
        }
        req.commuter = { uid: decoded.uid, email: decoded.email || null, profile: commuterSnapshot.val() };
        return next();
    } catch (error) {
        console.error("Commuter verification error:", error.message);
        return res.status(401).json({ success: false, message: "Invalid or expired commuter token." });
    }
}

module.exports = verifyCommuter;
