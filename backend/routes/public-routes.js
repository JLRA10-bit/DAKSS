
const express = require("express");

const {
    getPublicVehicles,
    getPublicQueue,
    getPublicIncoming,
    getPublicAnnouncements
} = require("../controllers/public-controller");

const router = express.Router();

// PUBLIC: GET ALL VEHICLES
router.get("/vehicles", getPublicVehicles);

// PUBLIC: GET QUEUE BY TERMINAL
router.get("/queue/:terminalId", getPublicQueue);

// PUBLIC: GET INCOMING VEHICLES BY TERMINAL
router.get("/incoming/:terminalId", getPublicIncoming);

// PUBLIC: GET ACTIVE ANNOUNCEMENTS
router.get("/announcements", getPublicAnnouncements);

module.exports = router;
