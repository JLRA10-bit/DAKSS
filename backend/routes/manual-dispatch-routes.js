
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    manualDispatch
} = require("../controllers/manual-dispatch-controller");

const router = express.Router();

// Require an authenticated staff account.
router.use(verifyStaff);

// Manual dispatch is restricted to Admin accounts only.
router.use(authorizeRole("Admin"));

// POST /api/manual-dispatch
router.post("/", manualDispatch);

module.exports = router;
