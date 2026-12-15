
const express = require("express");
const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    createQRSession,
    joinQRSession,
    endQRSession
} = require("../controllers/qr-session-controller");

const router = express.Router();

router.use(verifyStaff);
router.use(authorizeRole("Admin", "Operator"));

router.post("/", createQRSession);
router.post("/:sessionId/join", joinQRSession);
router.post("/:sessionId/end", endQRSession);

module.exports = router;
