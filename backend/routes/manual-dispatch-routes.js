
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    manualDispatch
} = require("../controllers/manual-dispatch-controller");

const router = express.Router();

// Require an authenticated staff account.
router.use(verifyStaff);

// Only Admin and Operator can manually dispatch vehicles.
router.use(authorizeRole("Admin", "Operator"));

// POST /api/manual-dispatch
router.post("/", manualDispatch);

module.exports = router;
