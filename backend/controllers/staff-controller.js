
const { getAuth } = require("firebase-admin/auth");
const { firebaseAdminApp, database } = require("../config/firebase-admin");

const adminAuth = getAuth(firebaseAdminApp);

const ALLOWED_ROLES = ["Admin", "Operator", "Driver"];
const ALLOWED_STATUSES = ["active", "inactive"];
const ALLOWED_TERMINALS = ["terminalA", "terminalB"];


// GET ALL STAFF MEMBERS (ADMIN ONLY)
async function getAllStaff(req, res) {
    try {
        const snapshot = await database.ref("staff").once("value");
        const records = snapshot.val() || {};

        const staffMembers = Object.entries(records).map(([uid, staff]) => ({
            uid,
            createdAt: staff.createdAt || null,
            email: staff.email || null,
            fullName: staff.fullName || null,
            role: staff.role || null,
            status: staff.status || null,
            terminalId: staff.terminalId || null
        }));

        staffMembers.sort((a, b) =>
            (a.fullName || "").localeCompare(b.fullName || "")
        );

        return res.status(200).json({
            success: true,
            message: "Staff members retrieved successfully.",
            staff: staffMembers,
            count: staffMembers.length
        });

    } catch (error) {
        console.error("Get all staff error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve staff members."
        });
    }
}


// CREATE STAFF ACCOUNT (ADMIN ONLY)
async function createStaff(req, res) {
    let createdUser = null;

    try {
        const {
            fullName,
            email,
            password,
            role,
            terminalId
        } = req.body;

        if (
            typeof fullName !== "string" ||
            !fullName.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password ||
            typeof role !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Full name, email, password, and role are required."
            });
        }

        const cleanFullName = fullName.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanFullName.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Full name must not exceed 100 characters."
            });
        }

        if (cleanEmail.length > 254) {
            return res.status(400).json({
                success: false,
                message: "Email address is too long."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address."
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 6 characters."
            });
        }

        if (!ALLOWED_ROLES.includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff role."
            });
        }

        if (
            role === "Operator" &&
            !ALLOWED_TERMINALS.includes(terminalId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Operators must be assigned to Terminal A or Terminal B."
            });
        }

        const assignedTerminalId =
            role === "Operator" ? terminalId : null;

        createdUser = await adminAuth.createUser({
            email: cleanEmail,
            password,
            displayName: cleanFullName,
            disabled: false
        });

        const staffRecord = {
            createdAt: Date.now(),
            email: cleanEmail,
            fullName: cleanFullName,
            role,
            status: "active",
            terminalId: assignedTerminalId
        };

        await database.ref(`staff/${createdUser.uid}`).set(staffRecord);

        return res.status(201).json({
            success: true,
            message: "Staff account created successfully.",
            staff: {
                uid: createdUser.uid,
                ...staffRecord
            }
        });

    } catch (error) {
        console.error("Create staff error:", error);

        if (createdUser) {
            try {
                await adminAuth.deleteUser(createdUser.uid);
            } catch (cleanupError) {
                console.error(
                    "Staff account cleanup error:",
                    cleanupError.message
                );
            }
        }

        if (error.code === "auth/email-already-exists") {
            return res.status(409).json({
                success: false,
                message: "An account with this email address already exists."
            });
        }

        if (
            error.code === "auth/invalid-email" ||
            error.code === "auth/invalid-password" ||
            error.code === "auth/weak-password"
        ) {
            return res.status(400).json({
                success: false,
                message: "The email or password does not meet Firebase requirements."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to create staff account."
        });
    }
}


// UPDATE STAFF ACCOUNT STATUS (ADMIN ONLY)
async function updateStaffStatus(req, res) {
    try {
        const { uid } = req.params;
        const { status } = req.body;

        if (
            typeof uid !== "string" ||
            !uid.trim() ||
            /[.#$\/\[\]]/.test(uid)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff UID."
            });
        }

        if (!ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be active or inactive."
            });
        }

        if (uid === req.user.uid && status === "inactive") {
            return res.status(400).json({
                success: false,
                message: "You cannot deactivate your own account."
            });
        }

        const staffRef = database.ref(`staff/${uid}`);
        const snapshot = await staffRef.once("value");

        if (!snapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Staff account not found."
            });
        }

        const staff = snapshot.val();
        const authUser = await adminAuth.getUser(uid);

        await adminAuth.updateUser(uid, {
            disabled: status === "inactive"
        });

        try {
            await staffRef.update({ status });
        } catch (databaseError) {
            try {
                await adminAuth.updateUser(uid, {
                    disabled: authUser.disabled
                });
            } catch (rollbackError) {
                console.error("Staff status rollback error:", rollbackError);
            }

            throw databaseError;
        }

        return res.status(200).json({
            success: true,
            message: `Staff account ${status === "active" ? "activated" : "deactivated"} successfully.`,
            staff: {
                uid,
                fullName: staff.fullName || null,
                email: staff.email || null,
                role: staff.role || null,
                status,
                terminalId: staff.terminalId || null
            }
        });

    } catch (error) {
        console.error("Update staff status error:", error);

        if (error.code === "auth/user-not-found") {
            return res.status(404).json({
                success: false,
                message: "Firebase Authentication account not found."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to update staff account status."
        });
    }
}


// PERMANENTLY DELETE STAFF ACCOUNT (ADMIN ONLY)
async function deleteStaff(req, res) {
    const { uid } = req.params;

    let staffRecord = null;
    let authUser = null;
    let staffRecordRemoved = false;
    let authUserDisabled = false;

    try {
        if (
            typeof uid !== "string" ||
            !uid.trim() ||
            /[.#$\/\[\]]/.test(uid)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff UID."
            });
        }

        // Prevent an Admin from deleting their own account.
        if (uid === req.user.uid) {
            return res.status(400).json({
                success: false,
                message: "You cannot delete your own staff account."
            });
        }

        const staffRef = database.ref(`staff/${uid}`);
        const staffSnapshot = await staffRef.once("value");

        if (!staffSnapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Staff account not found."
            });
        }

        staffRecord = staffSnapshot.val();

        // Protect the last active Admin account.
        if (
            staffRecord.role === "Admin" &&
            staffRecord.status === "active"
        ) {
            const allStaffSnapshot = await database.ref("staff").once("value");
            const allStaff = allStaffSnapshot.val() || {};

            const activeAdminCount = Object.values(allStaff).filter(
                member =>
                    member &&
                    member.role === "Admin" &&
                    member.status === "active"
            ).length;

            if (activeAdminCount <= 1) {
                return res.status(400).json({
                    success: false,
                    message: "The last active Admin account cannot be deleted."
                });
            }
        }

        // Prevent deletion of a Driver assigned to a vehicle.
        if (staffRecord.role === "Driver") {
            const vehiclesSnapshot = await database.ref("vehicles").once("value");
            const vehicles = vehiclesSnapshot.val() || {};

            const assignedVehicle = Object.entries(vehicles).find(
                ([, vehicle]) =>
                    vehicle &&
                    vehicle.driver === uid
            );

            if (assignedVehicle) {
                return res.status(409).json({
                    success: false,
                    message: "This Driver is still assigned to a vehicle. Reassign the vehicle before deleting this account.",
                    assignedVehicleId: assignedVehicle[0]
                });
            }
        }

        // Verify the Firebase Authentication account exists.
        authUser = await adminAuth.getUser(uid);

        // Disable the account before removing its staff record.
        await adminAuth.updateUser(uid, {
            disabled: true
        });
        authUserDisabled = true;

        // Remove the staff profile.
        await staffRef.remove();
        staffRecordRemoved = true;

        // Permanently delete the Firebase Authentication account.
        await adminAuth.deleteUser(uid);

        return res.status(200).json({
            success: true,
            message: "Staff account permanently deleted successfully.",
            deletedStaff: {
                uid,
                fullName: staffRecord.fullName || null,
                email: staffRecord.email || null,
                role: staffRecord.role || null
            }
        });

    } catch (error) {
        console.error("Delete staff error:", error);

        // Restore the staff record if Auth deletion failed.
        if (staffRecordRemoved && staffRecord) {
            try {
                await database.ref(`staff/${uid}`).set(staffRecord);
            } catch (rollbackError) {
                console.error("Staff record restoration error:", rollbackError);
            }
        }

        // Restore the original Auth disabled state if the Auth user still exists.
        if (authUserDisabled && authUser) {
            try {
                await adminAuth.updateUser(uid, {
                    disabled: authUser.disabled
                });
            } catch (rollbackError) {
                console.error("Auth account restoration error:", rollbackError);
            }
        }

        if (error.code === "auth/user-not-found") {
            return res.status(404).json({
                success: false,
                message: "Firebase Authentication account not found."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to delete staff account. Please check the server logs."
        });
    }
}


module.exports = {
    getAllStaff,
    createStaff,
    updateStaffStatus,
    deleteStaff
};
