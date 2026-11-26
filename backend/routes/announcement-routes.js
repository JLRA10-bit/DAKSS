
const express = require("express");

const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");

const {
    createAnnouncement,
    updateAnnouncement,
    deactivateAnnouncement
} = require("../controllers/announcement-controller");

const router = express.Router();

// All announcement management routes require an authenticated Admin or Operator.
router.use(verifyStaff);
router.use(authorizeRole("Admin", "Operator"));

// POST: Create announcement.
router.post("/", createAnnouncement);

// PUT: Update announcement.
router.put("/:announcementId", updateAnnouncement);

// PATCH: Deactivate announcement.
router.patch("/:announcementId/deactivate", deactivateAnnouncement);

module.exports = router;
