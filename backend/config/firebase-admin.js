
const {
    initializeApp,
    cert,
    getApps
} = require("firebase-admin/app");

const {
    getDatabase
} = require("firebase-admin/database");

const path = require("path");
const fs = require("fs");

// Firebase Realtime Database URL
const databaseURL =
    process.env.FIREBASE_DATABASE_URL ||
    "https://dakss-dev-member2-default-rtdb.asia-southeast1.firebasedatabase.app/";

// Load Firebase credentials securely
function loadServiceAccount() {
    // Production: credentials supplied through Render environment variable
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        try {
            return JSON.parse(
                process.env.FIREBASE_SERVICE_ACCOUNT_JSON
            );
        } catch (error) {
            throw new Error(
                "FIREBASE_SERVICE_ACCOUNT_JSON contains invalid JSON."
            );
        }
    }

    // Local development: use the private JSON file
    const localCredentialPath = path.join(
        __dirname,
        "serviceAccountKey.json"
    );

    if (!fs.existsSync(localCredentialPath)) {
        throw new Error(
            "Firebase credentials not found. Configure FIREBASE_SERVICE_ACCOUNT_JSON or provide the local serviceAccountKey.json file."
        );
    }

    return require(localCredentialPath);
}

const serviceAccount = loadServiceAccount();

// Initialize Firebase Admin
const firebaseAdminApp = getApps().length
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccount),
        databaseURL
    });

// Connect to Realtime Database
const database = getDatabase(firebaseAdminApp);

console.log("DAKSS Firebase Admin connected successfully.");

module.exports = {
    firebaseAdminApp,
    database
};
