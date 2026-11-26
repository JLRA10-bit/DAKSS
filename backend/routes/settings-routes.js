
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    getSettings,
    updateTravelTime,
    updateDuplicateTapSeconds
} = require("../controllers/settings-controller");

const router = express.Router();

// PUBLIC: VIEW SYSTEM SETTINGS
router.get("/", getSettings);

// STAFF: UPDATE TRAVEL DURATION — ADMIN AND OPERATOR
router.put(
    "/travel-time/:direction",
    verifyStaff,
    authorizeRole("Admin", "Operator"),
    updateTravelTime
);

// ADMIN ONLY: UPDATE DUPLICATE TAP PROTECTION
router.put(
    "/duplicate-tap",
    verifyStaff,
    authorizeRole("Admin"),
    updateDuplicateTapSeconds
);

module.exports = router;
