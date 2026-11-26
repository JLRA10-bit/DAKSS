
const { database } = require("../config/firebase-admin");

const VALID_DIRECTIONS = [
    "terminalA_to_terminalB",
    "terminalB_to_terminalA"
];

const VALID_CATEGORIES = [
    "regular",
    "student",
    "senior"
];

// ==========================================
// GET ALL FARES
// ==========================================

async function getFares(req, res) {
    try {
        const snapshot = await database.ref("fares").once("value");

        return res.status(200).json({
            success: true,
            fares: snapshot.val() || {}
        });

    } catch (error) {
        console.error("Get fares error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve fare records."
        });
    }
}

// ==========================================
// UPDATE ONE FARE
// ==========================================

async function updateFare(req, res) {
    try {
        const { direction, category } = req.params;
        const { amount } = req.body;

        // Validate direction.
        if (!VALID_DIRECTIONS.includes(direction)) {
            return res.status(400).json({
                success: false,
                message: "Invalid fare direction."
            });
        }

        // Validate passenger category.
        if (!VALID_CATEGORIES.includes(category)) {
            return res.status(400).json({
                success: false,
                message: "Invalid passenger category."
            });
        }

        // Validate fare amount.
        const fareAmount = Number(amount);

        if (
            amount === null ||
            amount === undefined ||
            amount === "" ||
            !Number.isFinite(fareAmount) ||
            fareAmount <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Fare amount must be a valid positive number."
            });
        }

        const updatedFare = {
            amount: fareAmount,
            currency: "PHP",
            lastUpdated: Date.now(),
            updatedBy: req.user.uid
        };

        await database
            .ref(`fares/${direction}/${category}`)
            .set(updatedFare);

        return res.status(200).json({
            success: true,
            message: "Fare updated successfully.",
            direction,
            category,
            fare: updatedFare
        });

    } catch (error) {
        console.error("Update fare error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update fare."
        });
    }
}

module.exports = {
    getFares,
    updateFare
};
