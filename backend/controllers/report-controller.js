const { database } = require("../config/firebase-admin");
const ALLOWED_TYPES = ["service", "safety", "lost-item", "other"];
const ALLOWED_STATUSES = ["open", "in-review", "resolved", "closed"];
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

async function createReport(req, res) {
    const type = clean(req.body?.type, 20);
    const title = clean(req.body?.title, 100);
    const description = clean(req.body?.description, 3000);
    const plate = clean(req.body?.plate, 20);
    const itemDescription = clean(req.body?.itemDescription, 500);
    const contact = clean(req.body?.contact, 100);
    if (!ALLOWED_TYPES.includes(type) || title.length < 3 || description.length < 10) {
        return res.status(400).json({ success: false, message: "Provide a report type, a short title, and at least 10 characters of detail." });
    }
    if (type === "lost-item" && itemDescription.length < 3) return res.status(400).json({ success: false, message: "Describe the lost item." });
    try {
        const ref = database.ref("commuterReports").push();
        const report = {
            type, title, description, plate: plate || null,
            itemDescription: type === "lost-item" ? itemDescription : null,
            contact: contact || null, commuterUid: req.commuter.uid,
            status: "open", createdAt: Date.now(), updatedAt: Date.now()
        };
        await ref.set(report);
        return res.status(201).json({ success: true, reference: ref.key, message: "Your report was sent privately to DAKSS administrators." });
    } catch (error) {
        console.error("Create commuter report error:", error);
        return res.status(500).json({ success: false, message: "Unable to submit report." });
    }
}

async function listReports(req, res) {
    try {
        const [reportsSnapshot, commutersSnapshot] = await Promise.all([
            database.ref("commuterReports").once("value"), database.ref("commuters").once("value")
        ]);
        const commuters = commutersSnapshot.val() || {};
        const reports = Object.entries(reportsSnapshot.val() || {}).map(([id, report]) => ({
            id, type: report.type, title: report.title, description: report.description,
            plate: report.plate || "", itemDescription: report.itemDescription || "",
            contact: report.contact || "", status: report.status || "open",
            createdAt: report.createdAt, updatedAt: report.updatedAt,
            commuter: { name: commuters[report.commuterUid]?.fullName || "Unknown commuter", email: commuters[report.commuterUid]?.email || "" }
        })).sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
        return res.json({ success: true, reports });
    } catch (error) {
        console.error("List commuter reports error:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve reports." });
    }
}

async function updateReport(req, res) {
    const status = clean(req.body?.status, 20);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(req.params.reportId || "")) return res.status(400).json({ success: false, message: "Invalid report reference." });
    if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: "Invalid report status." });
    try {
        const ref = database.ref(`commuterReports/${req.params.reportId}`);
        const snap = await ref.once("value");
        if (!snap.exists()) return res.status(404).json({ success: false, message: "Report not found." });
        await ref.update({ status, updatedAt: Date.now(), updatedBy: req.user.uid });
        return res.json({ success: true, message: "Report status updated." });
    } catch (error) {
        console.error("Update commuter report error:", error);
        return res.status(500).json({ success: false, message: "Unable to update report." });
    }
}

module.exports = { createReport, listReports, updateReport };
