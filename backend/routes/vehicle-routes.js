
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");
const { database } = require("../config/firebase-admin");

const {
    registerVehicleRequest,
    assignVehicleQRCode,
    updateVehicle,
    deactivateVehicle
} = require("../controllers/vehicle-controller");

const router = express.Router();

// ==========================================
// VEHICLE MANAGEMENT SECURITY
// ==========================================

// All vehicle management routes require an authenticated Admin.
router.use(verifyStaff);
router.use(authorizeRole("Admin"));

// ==========================================
// GET ALL VEHICLES
// ==========================================

router.get("/", async (req, res) => {
    try {
        const snapshot = await database.ref("vehicles").once("value");

        return res.status(200).json({
            success: true,
            vehicles: snapshot.val() || {}
        });

    } catch (error) {
        console.error("Get vehicles error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve vehicle records."
        });
    }
});

// ==========================================
// REGISTER VEHICLE
// ==========================================

router.post("/", registerVehicleRequest);

// ==========================================
// ASSIGN / RETRIEVE VEHICLE QR CODE
// ==========================================

router.post("/:cardUID/qr", assignVehicleQRCode);

// ==========================================
// UPDATE VEHICLE
// ==========================================

router.put("/:cardUID", updateVehicle);

// ==========================================
// DEACTIVATE VEHICLE
// ==========================================

router.patch("/:cardUID/deactivate", deactivateVehicle);

module.exports = router;
