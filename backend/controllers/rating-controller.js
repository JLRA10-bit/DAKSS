const { database } = require("../config/firebase-admin");
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

function pairTrips(logs, now = Date.now()) {
    const groups = new Map();
    for (const log of Object.values(logs || {})) {
        if (!log?.tripId || !log.driverUID || !["departure", "arrival"].includes(log.type)) continue;
        if (!groups.has(log.tripId)) groups.set(log.tripId, {});
        const group = groups.get(log.tripId);
        if (!group[log.type] || Number(log.timestamp) < Number(group[log.type].timestamp)) group[log.type] = log;
    }
    return [...groups.entries()].flatMap(([tripId, group]) => {
        const d = group.departure, a = group.arrival;
        if (!d || !a || d.driverUID !== a.driverUID) return [];
        const departureTime = Number(d.timestamp), arrivalTime = Number(a.timestamp);
        if (!Number.isFinite(departureTime) || !Number.isFinite(arrivalTime) || arrivalTime < departureTime || arrivalTime > now || now - arrivalTime > MAX_AGE) return [];
        return [{ tripId, driverUID: d.driverUID, plate: d.plate || a.plate || "Vehicle", departureTime, arrivalTime }];
    });
}

async function eligibleTrips(req, res) {
    try {
        const snapshot = await database.ref("logs").once("value");
        const ratings = (await database.ref("driverRatings").once("value")).val() || {};
        const trips = pairTrips(snapshot.val()).filter(trip => !ratings[trip.tripId]?.[req.commuter.uid])
            .map(({ tripId, plate, departureTime, arrivalTime }) => ({ tripId, plate, departureTime, arrivalTime }));
        return res.json({ success: true, trips });
    } catch (error) {
        console.error("Eligible trips error:", error);
        return res.status(500).json({ success: false, message: "Unable to load eligible trips." });
    }
}

async function submitRating(req, res) {
    const { tripId } = req.params;
    const stars = Number(req.body?.stars);
    const comment = typeof req.body?.comment === "string" ? req.body.comment.trim().slice(0, 500) : "";
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(tripId || "") || !Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ success: false, message: "Choose a verified trip and a rating from 1 to 5 stars." });
    try {
        const logs = (await database.ref("logs").once("value")).val() || {};
        const trip = pairTrips(logs).find(item => item.tripId === tripId);
        if (!trip) return res.status(400).json({ success: false, message: "Completed trip could not be verified for rating." });
        const ref = database.ref(`driverRatings/${tripId}/${req.commuter.uid}`);
        const result = await ref.transaction(current => current ? undefined : {
            commuterUid: req.commuter.uid, driverUID: trip.driverUID,
            stars, comment, plate: trip.plate, departureTime: trip.departureTime,
            arrivalTime: trip.arrivalTime, createdAt: Date.now()
        });
        if (!result.committed) return res.status(409).json({ success: false, message: "You have already rated this trip." });
        return res.status(201).json({ success: true, message: "Rating submitted." });
    } catch (error) {
        console.error("Submit driver rating error:", error);
        return res.status(500).json({ success: false, message: "Unable to submit rating." });
    }
}

async function listRatings(req, res) {
    try {
        const [ratingsSnapshot, staffSnapshot] = await Promise.all([
            database.ref("driverRatings").once("value"), database.ref("staff").once("value")
        ]);
        const staff = staffSnapshot.val() || {};
        const ratings = [];
        for (const [tripId, entries] of Object.entries(ratingsSnapshot.val() || {})) {
            for (const [id, item] of Object.entries(entries || {})) {
                ratings.push({ id, tripId, driverName: staff[item.driverUID]?.fullName || "Former/unlisted driver", stars: item.stars, comment: item.comment || "", plate: item.plate || "", departureTime: item.departureTime, arrivalTime: item.arrivalTime, createdAt: item.createdAt });
            }
        }
        return res.json({ success: true, ratings });
    } catch (error) {
        console.error("List driver ratings error:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve driver ratings." });
    }
}

module.exports = { eligibleTrips, submitRating, listRatings, pairTrips };
