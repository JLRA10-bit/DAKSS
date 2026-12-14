const { database } = require("../config/firebase-admin");

function cleanString(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function createProfile(req, res) {
    try {
        const uid = req.user?.uid;
        const email = req.user?.email;
        const fullName = cleanString(req.body?.fullName, 80);
        if (!uid || !email || fullName.length < 2) {
            return res.status(400).json({ success: false, message: "A valid signed-in email and name are required." });
        }
        const [staff, existing] = await Promise.all([
            database.ref(`staff/${uid}`).once("value"),
            database.ref(`commuters/${uid}`).once("value")
        ]);
        if (staff.exists()) return res.status(403).json({ success: false, message: "Staff accounts cannot register as commuters." });
        if (existing.exists()) return res.status(409).json({ success: false, message: "A commuter profile already exists." });
        const profile = { uid, email, fullName, status: "active", createdAt: Date.now() };
        await database.ref(`commuters/${uid}`).set(profile);
        return res.status(201).json({ success: true, commuter: { uid, fullName } });
    } catch (error) {
        console.error("Create commuter profile error:", error);
        return res.status(500).json({ success: false, message: "Unable to create commuter profile." });
    }
}

async function getMe(req, res) {
    return res.json({ success: true, commuter: { uid: req.commuter.uid, fullName: req.commuter.profile.fullName || "Commuter" } });
}

module.exports = { createProfile, getMe };
