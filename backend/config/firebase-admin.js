
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

// Load your private Firebase service account key
const serviceAccount = require("./serviceAccountKey.json");

// Initialize Firebase Admin
const firebaseAdminApp = getApps().length
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccount),
        databaseURL: "https://dakss-dev-member2-default-rtdb.asia-southeast1.firebasedatabase.app/"
    });

// Connect to Realtime Database
const database = getDatabase(firebaseAdminApp);

console.log("DAKSS Firebase Admin connected successfully.");

module.exports = {
    firebaseAdminApp,
    database
};
