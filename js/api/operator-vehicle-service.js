
import { apiPatch } from "./api-client.js";

export async function updateOperatorSeatStatus(plate, seatStatus) {
    if (typeof plate !== "string" || !plate.trim()) {
        throw new Error("Vehicle plate number is required.");
    }

    if (!["many", "few", "full"].includes(seatStatus)) {
        throw new Error("Seat status must be many, few, or full.");
    }

    return await apiPatch("/api/operator-vehicles/seat-status", {
        plate: plate.trim().toUpperCase(),
        seatStatus
    });
}
