
const { getAuth } = require("firebase-admin/auth");
const { database } = require("../config/firebase-admin");

const ALLOWED_ROLES = ["Admin", "Operator", "Driver"];

async function verifyStaff(req, res, next) {
    try {
        // Get Firebase ID token
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required."
            });
        }

        const idToken = authHeader.split(" ")[1];

        if (!idToken) {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required."
            });
        }

        // Verify Firebase Authentication token
        const decodedToken = await getAuth().verifyIdToken(idToken);

        // Retrieve staff profile
        const snapshot = await database
            .ref(`staff/${decodedToken.uid}`)
            .once("value");

        if (!snapshot.exists()) {
            return res.status(403).json({
                success: false,
                message: "Staff profile not found."
            });
        }

        const staff = snapshot.val();

        // Verify account status
        if (staff.status !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your staff account is inactive."
            });
        }

        // Verify staff role
        if (!ALLOWED_ROLES.includes(staff.role)) {
            return res.status(403).json({
                success: false,
                message: "Invalid staff role."
            });
        }

        // Attach verified staff information
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email || staff.email,
            staffId: staff.staffId || null,
            fullName: staff.fullName || "",
            displayName: staff.fullName || "",
            role: staff.role,
            status: staff.status
        };

        return next();

    } catch (error) {
        console.error("Staff verification error:", error.message);

        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token."
        });
    }
}

module.exports = verifyStaff;
