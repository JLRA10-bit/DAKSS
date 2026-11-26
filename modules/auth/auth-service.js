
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


/* =========================================
   DAKSS AUTHENTICATION SERVICE
   ========================================= */

const ALLOWED_ROLES = ["Admin", "Operator", "Driver"];

const BACKEND_URL = "http://localhost:3000";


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

        // Step 2: Get the Firebase ID token
        const idToken = await user.getIdToken();

        // Step 3: Ask the backend to verify the logged-in staff member
        const response = await fetch(`${BACKEND_URL}/api/staff/me`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${idToken}`
            }
        });

        const result = await response.json();

        // Step 4: Reject unsuccessful backend verification
        if (!response.ok || !result.success) {
            await signOut(auth);

            throw new Error(
                result.message || "Backend staff verification failed."
            );
        }

        const staffData = result.staff;

        // Step 5: Validate the returned staff role
        if (!ALLOWED_ROLES.includes(staffData.role)) {
            await signOut(auth);
            throw new Error("Unauthorized user role.");
        }

        // Step 6: Validate account status
        if (staffData.status !== "active") {
            await signOut(auth);
            throw new Error("Your account is inactive.");
        }

        // Step 7: Return verified login information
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
