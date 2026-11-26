
const crypto = require("crypto");

function verifyDevice(req, res, next) {

    const configuredKey = process.env.DEVICE_API_KEY;
    const receivedKey = req.headers["x-device-api-key"];

    if (!configuredKey) {
        console.error("DEVICE_API_KEY is missing from environment.");

        return res.status(500).json({
            success: false,
            message: "Device authentication is not configured."
        });
    }

    if (
        typeof receivedKey !== "string" ||
        receivedKey.length !== configuredKey.length
    ) {
        return res.status(401).json({
            success: false,
            message: "Invalid device API key."
        });
    }

    const isValid = crypto.timingSafeEqual(
        Buffer.from(receivedKey),
        Buffer.from(configuredKey)
    );

    if (!isValid) {
        return res.status(401).json({
            success: false,
            message: "Invalid device API key."
        });
    }

    req.deviceAuthenticated = true;

    next();
}

module.exports = verifyDevice;
