const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

class MemoryDatabase {
    constructor() { this.data = {}; this.counter = 0; }
    reset(data = {}) { this.data = structuredClone(data); this.counter = 0; }
    ref(path = "") {
        const parts = path ? path.split("/").filter(Boolean) : [];
        const get = () => parts.reduce((value, part) => value?.[part], this.data) ?? null;
        const set = value => {
            if (!parts.length) { this.data = structuredClone(value); return; }
            let target = this.data;
            for (const part of parts.slice(0, -1)) target = target[part] ||= {};
            target[parts.at(-1)] = structuredClone(value);
        };
        return {
            key: parts.at(-1) || null,
            once: async () => { const value = get(); return { val: () => structuredClone(value), exists: () => value !== null }; },
            set: async value => set(value),
            update: async value => set({ ...(get() || {}), ...structuredClone(value) }),
            push: () => { const key = `test-key-${++this.counter}`; return this.ref(parts.concat(key).join("/")); },
            child: key => this.ref(parts.concat(key).join("/")),
            transaction: async updater => {
                const next = updater(get());
                if (next === undefined) return { committed: false, snapshot: { val: get } };
                set(next);
                return { committed: true, snapshot: { val: get } };
            }
        };
    }
}

const memoryDb = new MemoryDatabase();
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === "../config/firebase-admin") return { database: memoryDb };
    if (request === "firebase-admin/auth") return { getAuth: () => ({
        verifyIdToken: async token => {
            const users = { commuter: { uid: "commuter-1", email: "commuter@example.test" }, admin: { uid: "admin-1", email: "admin@example.test" }, driver: { uid: "driver-1", email: "driver@example.test" } };
            if (!users[token]) throw new Error("invalid token");
            return users[token];
        }
    }) };
    return originalLoad.call(this, request, parent, isMain);
};

const verifyCommuter = require("../middleware/verify-commuter");
const verifyStaff = require("../middleware/verify-staff");
const authorizeRole = require("../middleware/authorize-role");
const community = require("../controllers/community-controller");
const reports = require("../controllers/report-controller");
const ratings = require("../controllers/rating-controller");

function response() {
    return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
async function runMiddleware(middleware, req) {
    const res = response(); let calledNext = false;
    await middleware(req, res, () => { calledNext = true; });
    return { res, calledNext };
}

test.beforeEach(() => memoryDb.reset({
    commuters: { "commuter-1": { fullName: "Test Commuter", email: "commuter@example.test", status: "active" } },
    staff: { "admin-1": { fullName: "Test Admin", email: "admin@example.test", role: "Admin", status: "active" }, "driver-1": { role: "Driver", status: "active" } }
}));

test("commuter middleware rejects guests and verifies active commuter identity", async () => {
    const denied = await runMiddleware(verifyCommuter, { headers: {} });
    assert.equal(denied.res.statusCode, 401);
    const allowed = await runMiddleware(verifyCommuter, { headers: { authorization: "Bearer commuter" } });
    assert.equal(allowed.calledNext, true);
    assert.equal(allowed.res.statusCode, 200);
});

test("staff middleware plus Admin role guard denies driver access to private endpoints", async () => {
    const req = { headers: { authorization: "Bearer driver" } };
    const checked = await runMiddleware(verifyStaff, req);
    assert.equal(checked.calledNext, true);
    const denied = await runMiddleware(authorizeRole("Admin"), req);
    assert.equal(denied.res.statusCode, 403);
    const adminReq = { headers: { authorization: "Bearer admin" } };
    await runMiddleware(verifyStaff, adminReq);
    const allowed = await runMiddleware(authorizeRole("Admin"), adminReq);
    assert.equal(allowed.calledNext, true);
});

test("public community projection omits account IDs from posts, likes, and comments", async () => {
    await memoryDb.ref("communityPosts/post-1").set({ text: "Hello", authorUid: "private-user", createdAt: 10, likes: { "private-user": true }, comments: { c1: { text: "Thanks", authorUid: "private-user", createdAt: 11 } } });
    const res = response();
    await community.listPosts({}, res);
    assert.equal(res.body.posts.length, 1);
    assert.equal(res.body.posts[0].text, "Hello");
    assert.equal("authorUid" in res.body.posts[0], false);
    assert.equal("authorUid" in res.body.posts[0].comments[0], false);
});

test("report submission validates input and stores private identity for Admin review", async () => {
    const req = { commuter: { uid: "commuter-1" }, body: { type: "lost-item", title: "Lost bag", description: "A blue bag was left at the terminal.", itemDescription: "Blue canvas bag", contact: "user@example.test" } };
    const res = response();
    await reports.createReport(req, res);
    assert.equal(res.statusCode, 201);
    assert.ok(res.body.reference);
    const stored = (await memoryDb.ref("commuterReports").once("value")).val();
    assert.equal(Object.values(stored)[0].commuterUid, "commuter-1");
    const invalid = response();
    await reports.createReport({ ...req, body: { type: "lost-item", title: "x", description: "short" } }, invalid);
    assert.equal(invalid.statusCode, 400);
    const reportId = Object.keys(stored)[0];
    const update = response();
    await reports.updateReport({ params: { reportId }, body: { status: "resolved" }, user: { uid: "admin-1" } }, update);
    assert.equal(update.statusCode, 200);
    assert.equal((await memoryDb.ref(`commuterReports/${reportId}`).once("value")).val().status, "resolved");
});

test("only completed trips with the same recorded driver are eligible, and duplicate ratings are rejected", async () => {
    const now = Date.now();
    const logs = {
        d1: { tripId: "trip-good", driverUID: "driver-1", type: "departure", timestamp: now - 2000, plate: "ABC-123" },
        a1: { tripId: "trip-good", driverUID: "driver-1", type: "arrival", timestamp: now - 1000, plate: "ABC-123" },
        d2: { tripId: "trip-bad", driverUID: "driver-1", type: "departure", timestamp: now - 2000, plate: "BAD-123" },
        a2: { tripId: "trip-bad", driverUID: "other-driver", type: "arrival", timestamp: now - 1000, plate: "BAD-123" }
    };
    await memoryDb.ref("logs").set(logs);
    assert.equal(ratings.pairTrips(logs, now).length, 1);
    const req = { commuter: { uid: "commuter-1" }, params: { tripId: "trip-good" }, body: { stars: 5, comment: "Great" } };
    const first = response(); await ratings.submitRating(req, first); assert.equal(first.statusCode, 201);
    const again = response(); await ratings.submitRating(req, again); assert.equal(again.statusCode, 409);
    const invalid = response(); await ratings.submitRating({ ...req, params: { tripId: "trip-bad" } }, invalid); assert.equal(invalid.statusCode, 400);
});
