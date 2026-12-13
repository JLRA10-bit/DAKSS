
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    updateOperatorSeatStatus
} = require("../controllers/operator-vehicle-controller");

const {
    processQRRequest
} = require("../controllers/rfid-processing-controller");

const router = express.Router();

// ==========================================
// OPERATOR VEHICLE SECURITY
// ==========================================

router.use(verifyStaff);
router.use(authorizeRole("Admin", "Operator"));

// ==========================================
// UPDATE VEHICLE SEAT STATUS
// ==========================================

router.patch("/seat-status", updateOperatorSeatStatus);

// ==========================================
// PROCESS VEHICLE QR SCAN
// ==========================================

router.post("/qr-scan", processQRRequest);

module.exports = router;
