
const express = require("express");
const verifyDevice = require("../middleware/verify-device");

const {
    validateRFIDRequest
} = require("../controllers/rfid-controller");

const {
    processRFIDRequest
} = require("../controllers/rfid-processing-controller");
const router = express.Router();

// Test ESP32 device authentication
router.post("/test", verifyDevice, (req, res) => {
    res.json({
        success: true,
        message: "DAKSS device authentication successful!",
        deviceAuthenticated: true
    });
});

// Validate an RFID scan
router.post("/validate-scan", verifyDevice, validateRFIDRequest);
// Process an actual RFID scan
router.post("/process-scan", verifyDevice, processRFIDRequest);

module.exports = router;
