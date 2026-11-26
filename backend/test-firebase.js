
const { database } = require("./config/firebase-admin");

async function testFirebaseConnection() {
    try {
        console.log("Testing DAKSS Firebase connection...");

        const snapshot = await database.ref("staff").once("value");

        console.log("================================");
        console.log("FIREBASE CONNECTION SUCCESSFUL!");
        console.log("Staff records found:", snapshot.numChildren());
        console.log("================================");

        process.exit(0);

    } catch (error) {
        console.error("FIREBASE CONNECTION FAILED!");
        console.error(error.message);
        process.exit(1);
    }
}

testFirebaseConnection();
