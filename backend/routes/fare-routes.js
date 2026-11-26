
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    getFares,
    updateFare
} = require("../controllers/fare-controller");

const router = express.Router();

// ==========================================
// PUBLIC: VIEW ALL FARES
// ==========================================

router.get("/", getFares);

// ==========================================
// STAFF: UPDATE FARES
// ADMIN AND OPERATOR ONLY
// ==========================================

router.put(
    "/:direction/:category",
    verifyStaff,
    authorizeRole("Admin", "Operator"),
    updateFare
);

module.exports = router;
