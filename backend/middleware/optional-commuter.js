const { getAuth } = require("firebase-admin/auth");
const { database } = require("../config/firebase-admin");

async function optionalCommuter(req, res, next) {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) return next();
    try {
        const decoded = await getAuth().verifyIdToken(header.slice(7));
        const [staff, commuter] = await Promise.all([
            database.ref(`staff/${decoded.uid}`).once("value"),
            database.ref(`commuters/${decoded.uid}`).once("value")
        ]);
        if (!staff.exists() && commuter.exists() && commuter.val()?.status === "active") {
            req.commuter = { uid: decoded.uid };
        }
    } catch (_) {
        // Invalid optional credentials do not prevent anonymous public browsing.
    }
    return next();
}

module.exports = optionalCommuter;
