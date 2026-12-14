const express = require("express");
const { getAuth } = require("firebase-admin/auth");
const verifyCommuter = require("../middleware/verify-commuter");
const { createProfile, getMe } = require("../controllers/commuter-controller");
const router = express.Router();

// Profile creation is allowed only for a valid Firebase account token.
router.post("/register", async (req, res, next) => {
    try {
        const header = req.headers.authorization || "";
        if (!header.startsWith("Bearer ")) return res.status(401).json({ success: false, message: "Sign-in is required." });
        const decoded = await getAuth().verifyIdToken(header.slice(7));
        req.user = { uid: decoded.uid, email: decoded.email || null };
        return next();
    } catch (_) {
        return res.status(401).json({ success: false, message: "Invalid or expired account token." });
    }
}, createProfile);
router.get("/me", verifyCommuter, getMe);

module.exports = router;
