
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    getAllStaff,
    createStaff,
    updateStaffStatus,
    deleteStaff
} = require("../controllers/staff-controller");

const router = express.Router();

// GET CURRENTLY AUTHENTICATED STAFF PROFILE
router.get("/me", verifyStaff, (req, res) => {
    return res.json({
        success: true,
        message: "Staff profile verified successfully.",
        staff: req.user
    });
});

// TEST ADMIN-ONLY ACCESS
router.get(
    "/admin-test",
    verifyStaff,
    authorizeRole("Admin"),
    (req, res) => {
        return res.json({
            success: true,
            message: "Admin authorization successful!",
            role: req.user.role
        });
    }
);

// GET ALL STAFF MEMBERS (ADMIN ONLY)
router.get(
    "/",
    verifyStaff,
    authorizeRole("Admin"),
    getAllStaff
);

// CREATE STAFF ACCOUNT (ADMIN ONLY)
router.post(
    "/",
    verifyStaff,
    authorizeRole("Admin"),
    createStaff
);

// ACTIVATE OR DEACTIVATE STAFF ACCOUNT (ADMIN ONLY)
router.patch(
    "/:uid/status",
    verifyStaff,
    authorizeRole("Admin"),
    updateStaffStatus
);

// PERMANENTLY DELETE STAFF ACCOUNT (ADMIN ONLY)
router.delete(
    "/:uid",
    verifyStaff,
    authorizeRole("Admin"),
    deleteStaff
);

module.exports = router;
