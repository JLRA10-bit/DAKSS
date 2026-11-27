
import { auth, db as database } from "../../js/firebase/firebase-config.js";

import {
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

import {
    ref,
    get
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";

import {
    apiGet
} from "../../js/api/api-client.js";

/* =========================================
   DAKSS AUTHENTICATION SERVICE
   ========================================= */

const ALLOWED_ROLES = ["Admin", "Operator", "Driver"];

/* =========================================
   LOGIN WITH BACKEND VERIFICATION
   ========================================= */

export async function loginUser(email, password) {

    try {

        // Step 1: Sign in through Firebase Authentication
        const userCredential = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        const user = userCredential.user;

        // Step 2: Ask the shared API client to verify the staff member
        // The API client automatically obtains the Firebase ID token
        // and uses the currently selected backend address.

        let result;

        try {

            result = await apiGet("/api/staff/me");

        } catch (error) {

            // Sign out if backend verification fails
            await signOut(auth);

            throw error;

        }

        // Step 3: Reject unsuccessful backend verification
        if (!result || !result.success) {

            await signOut(auth);

            throw new Error(
                result?.message || "Backend staff verification failed."
            );

        }

        const staffData = result.staff;

        // Step 4: Validate the returned staff role
        if (!staffData || !ALLOWED_ROLES.includes(staffData.role)) {

            await signOut(auth);

            throw new Error("Unauthorized user role.");

        }

        // Step 5: Validate account status
        if (staffData.status !== "active") {

            await signOut(auth);

            throw new Error("Your account is inactive.");

        }

        // Step 6: Return verified login information
        return {
            success: true,
            user: user,
            staff: staffData,
            role: staffData.role
        };

    } catch (error) {

        console.error("Login error:", error);

        throw error;

    }

}

/* =========================================
   LOGOUT
   ========================================= */

export async function logoutUser() {

    await signOut(auth);

    return {
        success: true,
        message: "Successfully logged out."
    };

}

/* =========================================
   SESSION MONITOR
   ========================================= */

export function monitorAuthState(callback) {

    return onAuthStateChanged(auth, callback);

}

/* =========================================
   GET CURRENT USER
   ========================================= */

export function getCurrentUser() {

    return auth.currentUser;

}

/* =========================================
   GET STAFF PROFILE
   ========================================= */

export async function getStaffProfile(uid) {

    const staffRef = ref(database, `staff/${uid}`);
    const snapshot = await get(staffRef);

    if (!snapshot.exists()) {
        return null;
    }

    return snapshot.val();

}

/* =========================================
   ROLE VALIDATION
   ========================================= */

export function hasRole(userRole, requiredRole) {

    return userRole === requiredRole;

}

/* =========================================
   DASHBOARD REDIRECTION
   ========================================= */

export function getDashboardPath(role) {

    const dashboards = {

        Admin: "./dashboards/admin/dashboard.html",

        Operator: "./dashboards/operator/dashboard.html",

        Driver: "./dashboards/driver/dashboard.html"

    };

    return dashboards[role] || null;

}
