
require("dotenv").config();

const express = require("express");
const cors = require("cors");

// Firebase Admin connection
const { database } = require("./config/firebase-admin");

// Load API routes
const staffRoutes = require("./routes/staff-routes");
const deviceRoutes = require("./routes/device-routes");
const vehicleRoutes = require("./routes/vehicle-routes");
const operatorVehicleRoutes = require("./routes/operator-vehicle-routes");
const fareRoutes = require("./routes/fare-routes");
const publicRoutes = require("./routes/public-routes");
const announcementRoutes = require("./routes/announcement-routes");
const settingsRoutes = require("./routes/settings-routes");
const manualDispatchRoutes = require("./routes/manual-dispatch-routes");
const driverRoutes = require("./routes/driver-routes");
const commuterRoutes = require("./routes/commuter-routes");
const communityRoutes = require("./routes/community-routes");
const ratingRoutes = require("./routes/rating-routes");
const reportRoutes = require("./routes/report-routes");

const app = express();
const PORT = process.env.PORT || 3000;

// Allowed frontend origins
const configuredOrigins = process.env.FRONTEND_ORIGINS
    ? process.env.FRONTEND_ORIGINS.split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
    : [];

const allowedOrigins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    ...configuredOrigins
];

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests without an Origin header (e.g. device/server tools)
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed by DAKSS CORS policy."));
    }
}));

// Middleware
app.use(express.json({ limit: "100kb" }));

// Main test route
app.get("/", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "DAKSS Backend Server is running!",
        project: "DAKSS"
    });
});

// Firebase connection test route
app.get("/api/health", async (req, res) => {
    try {
        const snapshot = await database.ref("staff").once("value");

        return res.status(200).json({
            success: true,
            firebase: "connected",
            staffRecords: snapshot.numChildren()
        });

    } catch (error) {
        console.error("Health check error:", error);

        return res.status(500).json({
            success: false,
            firebase: "connection failed",
            message: "Unable to verify Firebase connection."
        });
    }
});

// Register API routes
app.use("/api/staff", staffRoutes);
app.use("/api/device", deviceRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/operator-vehicles", operatorVehicleRoutes);
app.use("/api/fares", fareRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/manual-dispatch", manualDispatchRoutes);
app.use("/api/driver", driverRoutes);
app.use("/api/commuters", commuterRoutes);
app.use("/api/community", communityRoutes);
app.use("/api/ratings", ratingRoutes);
app.use("/api/reports", reportRoutes);

// Handle unknown routes
app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "API endpoint not found."
    });
});

// Centralized error handler
app.use((error, req, res, next) => {
    console.error("Unhandled server error:", error);

    if (res.headersSent) {
        return next(error);
    }

    return res.status(error.status === 413 ? 413 : 500).json({
        success: false,
        message: error.status === 413
            ? "Request body is too large."
            : "An unexpected server error occurred."
    });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log("================================");
    console.log("DAKSS BACKEND SERVER STARTED");
    console.log(`Server: http://0.0.0.0:${PORT}`);
    console.log("================================");
});
