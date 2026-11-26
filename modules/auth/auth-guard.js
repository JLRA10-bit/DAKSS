
import {
    monitorAuthState,
    getStaffProfile,
    logoutUser
} from "./auth-service.js";

/* =========================================
   DAKSS AUTHENTICATION GUARD
   ========================================= */

export function protectDashboard(requiredRole) {

    const allowedRoles = ["Admin", "Operator", "Driver"];

    if (!allowedRoles.includes(requiredRole)) {
        throw new Error("Invalid dashboard role.");
    }

    let checking = false;

    const unsubscribe = monitorAuthState(async (user) => {

        if (checking) return;

        checking = true;

        try {

            // Check if user is logged in
            if (!user) {
                window.location.replace("../../login.html");
                return;
            }

            // Retrieve staff profile
            const staff = await getStaffProfile(user.uid);

            // Check if staff record exists
            if (!staff) {
                await logoutUser();
                window.location.replace("../../login.html");
                return;
            }

            // Check account status
            if (staff.status !== "active") {
                await logoutUser();
                window.location.replace("../../login.html");
                return;
            }

            // Check user role
            if (staff.role !== requiredRole) {
                await logoutUser();
                window.location.replace("../../login.html");
                return;
            }

            // User is authorized
            console.log(
                `DAKSS Access Granted: ${staff.role}`
            );

            document.dispatchEvent(
                new CustomEvent("dakss-authenticated", {
                    detail: {
                        user: user,
                        staff: staff,
                        role: staff.role
                    }
                })
            );

        } catch (error) {

            console.error("Dashboard authorization error:", error);

            try {
                await logoutUser();
            } catch (logoutError) {
                console.error("Logout error:", logoutError);
            }

            window.location.replace("../../login.html");

        } finally {

            checking = false;

        }

    });

    return unsubscribe;

}