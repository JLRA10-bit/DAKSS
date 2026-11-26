
const express = require("express");
const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const router = express.Router();

// Get the currently authenticated staff profile
router.get("/me", verifyStaff, (req, res) => {
    res.json({
        success: true,
        message: "Staff profile verified successfully.",
        staff: req.user
    });
});

// Test Admin-only access
router.get(
    "/admin-test",
    verifyStaff,
    authorizeRole("Admin"),
    (req, res) => {
        res.json({
            success: true,
            message: "Admin authorization successful!",
            role: req.user.role
        });
    }
);

module.exports = router;
