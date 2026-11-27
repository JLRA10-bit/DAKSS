
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    getMyAssignedVehicles
} = require("../controllers/driver-controller");

const router = express.Router();

// Only authenticated Drivers may access these endpoints.
router.use(verifyStaff);
router.use(authorizeRole("Driver"));

router.get("/my-vehicles", getMyAssignedVehicles);

module.exports = router;