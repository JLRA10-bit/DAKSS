
const { database } = require("../config/firebase-admin");

function cleanString(value, max) {
    return typeof value === "string"
        ? value.trim().slice(0, max)
        : "";
}

function normalizeNickname(value) {
    return cleanString(value, 24).replace(/\s+/g, " ");
}

function makeNicknameKey(value) {
    return normalizeNickname(value).toLowerCase();
}

function isValidNickname(value) {
    return /^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$/.test(value);
}

async function reserveNickname(nickname, uid) {
    const nicknameKey = makeNicknameKey(nickname);

    // Check existing commuter profiles, including older profiles
    // that may not yet have a nickname reservation record.
    const existingProfiles = await database
        .ref("commuters")
        .orderByChild("nicknameKey")
        .equalTo(nicknameKey)
        .once("value");

    let alreadyUsed = false;

    existingProfiles.forEach(snapshot => {
        if (snapshot.key !== uid) {
            alreadyUsed = true;
        }
    });

    if (alreadyUsed) {
        return {
            success: false,
            message: "That nickname is already taken. Please choose another."
        };
    }

    // Reserve the nickname so two accounts cannot claim the same
    // nickname at the same time.
    const reservationRef = database.ref(`commuterNicknames/${nicknameKey}`);

    const result = await reservationRef.transaction(current => {
        if (current === null || current === uid) {
            return uid;
        }

        return;
    });

    if (!result.committed || result.snapshot.val() !== uid) {
        return {
            success: false,
            message: "That nickname is already taken. Please choose another."
        };
    }

    return {
        success: true,
        nicknameKey,
        reservationRef
    };
}

async function releaseNicknameReservation(reservationRef, uid) {
    if (!reservationRef) return;

    try {
        await reservationRef.transaction(current => {
            return current === uid ? null : current;
        });
    } catch (error) {
        console.error("Nickname reservation cleanup error:", error);
    }
}

/*
 * POST /api/commuters/register
 *
 * New account:
 *   Requires fullName and nickname.
 *
 * Existing account without a nickname:
 *   Requires nickname only.
 *
 * Existing account with a nickname:
 *   Cannot change the nickname.
 */
async function createProfile(req, res) {
    let reservationRef = null;

    try {
        const uid = req.user?.uid;
        const email = req.user?.email;

        const fullName = cleanString(req.body?.fullName, 80);
        const nickname = normalizeNickname(req.body?.nickname);

        if (!uid || !email) {
            return res.status(401).json({
                success: false,
                message: "A valid signed-in account is required."
            });
        }

        if (!isValidNickname(nickname)) {
            return res.status(400).json({
                success: false,
                message: "Nickname must be 3–24 characters and may contain letters, numbers, spaces, underscores, or hyphens."
            });
        }

        const [staffSnapshot, profileSnapshot] = await Promise.all([
            database.ref(`staff/${uid}`).once("value"),
            database.ref(`commuters/${uid}`).once("value")
        ]);

        if (staffSnapshot.exists()) {
            return res.status(403).json({
                success: false,
                message: "Staff accounts cannot register as commuters."
            });
        }

        const existingProfile = profileSnapshot.val();

        // Existing account: allow nickname setup only if one has
        // never been assigned. Do not allow nickname changes.
        if (existingProfile) {
            if (existingProfile.status !== "active") {
                return res.status(403).json({
                    success: false,
                    message: "This commuter account is not active."
                });
            }

            if (existingProfile.nickname) {
                return res.status(409).json({
                    success: false,
                    message: "Your nickname has already been set and cannot be changed."
                });
            }

            const reservation = await reserveNickname(nickname, uid);

            if (!reservation.success) {
                return res.status(409).json({
                    success: false,
                    message: reservation.message
                });
            }

            reservationRef = reservation.reservationRef;

            await database.ref(`commuters/${uid}`).update({
                nickname,
                nicknameKey: reservation.nicknameKey,
                nicknameSetAt: Date.now()
            });

            return res.json({
                success: true,
                message: "Your commuter nickname has been set.",
                commuter: {
                    uid,
                    nickname,
                    fullName: existingProfile.fullName || ""
                }
            });
        }

        // New account registration requires the commuter's full name.
        if (fullName.length < 2) {
            return res.status(400).json({
                success: false,
                message: "Please enter your full name."
            });
        }

        const reservation = await reserveNickname(nickname, uid);

        if (!reservation.success) {
            return res.status(409).json({
                success: false,
                message: reservation.message
            });
        }

        reservationRef = reservation.reservationRef;

        const profile = {
            uid,
            email,
            fullName,
            nickname,
            nicknameKey: reservation.nicknameKey,
            status: "active",
            createdAt: Date.now(),
            nicknameSetAt: Date.now()
        };

        await database.ref(`commuters/${uid}`).set(profile);

        return res.status(201).json({
            success: true,
            message: "Commuter account created successfully.",
            commuter: {
                uid,
                fullName,
                nickname
            }
        });

    } catch (error) {
        console.error("Create commuter profile error:", error);

        await releaseNicknameReservation(reservationRef, req.user?.uid);

        return res.status(500).json({
            success: false,
            message: "Unable to save the commuter profile. Please try again."
        });
    }
}

/*
 * GET /api/commuters/me
 *
 * This is a private, authenticated endpoint.
 * It returns the signed-in commuter's own profile.
 */
async function getMe(req, res) {
    const profile = req.commuter?.profile;

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Commuter profile not found."
        });
    }

    return res.json({
        success: true,
        commuter: {
            uid: req.commuter.uid,
            fullName: profile.fullName || "",
            nickname: profile.nickname || null,
            needsNicknameSetup: !profile.nickname,
            status: profile.status || "active"
        }
    });
}

module.exports = {
    createProfile,
    getMe
};
