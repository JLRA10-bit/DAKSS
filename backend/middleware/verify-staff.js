
const { getAuth } = require("firebase-admin/auth");
const { database } = require("../config/firebase-admin");

async function verifyStaff(req, res, next) {
    try {
        // Get the Firebase ID token from the request
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required."
            });
        }

        const idToken = authHeader.split(" ")[1];

        // Verify the token using Firebase Admin
        const decodedToken = await getAuth().verifyIdToken(idToken);

        // Retrieve the staff profile using the verified UID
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

        // Check whether the staff account is active
        if (staff.status !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your staff account is inactive."
            });
        }

        // Attach verified information to the request
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email,
            staffId: staff.staffId,
            displayName: staff.displayName,
            role: staff.role,
            status: staff.status
        };

        next();

    } catch (error) {
        console.error("Staff verification error:", error.message);

        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token."
        });
    }
}

module.exports = verifyStaff;
