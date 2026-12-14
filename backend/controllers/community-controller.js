
const { database } = require("../config/firebase-admin");

const MAX_POSTS = 100;

const clean = (value, max) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";

const validId = value =>
    typeof value === "string" &&
    /^[A-Za-z0-9_-]{1,128}$/.test(value);

async function getPublicNickname(uid) {
    if (!uid) return "Former commuter";

    const snapshot = await database
        .ref(`commuters/${uid}/nickname`)
        .once("value");

    return snapshot.val() || "Former commuter";
}

async function requireNickname(uid) {
    if (!uid) return null;

    const snapshot = await database
        .ref(`commuters/${uid}`)
        .once("value");

    const profile = snapshot.val();

    if (!profile || profile.status !== "active" || !profile.nickname) {
        return null;
    }

    return profile.nickname;
}

async function listPosts(req, res) {
    try {
        const snap = await database
            .ref("communityPosts")
            .once("value");

        const rawPosts = Object.entries(snap.val() || {})
            .map(([id, post]) => ({ id, ...post }))
            .sort((a, b) =>
                Number(b.createdAt || 0) - Number(a.createdAt || 0)
            )
            .slice(0, MAX_POSTS);

        const rows = await Promise.all(
            rawPosts.map(async post => {
                const authorNickname = await getPublicNickname(
                    post.authorUid
                );

                const comments = await Promise.all(
                    Object.entries(post.comments || {}).map(
                        async ([commentId, item]) => ({
                            id: commentId,
                            text: item.text || "",
                            createdAt: item.createdAt || 0,
                            authorNickname: await getPublicNickname(
                                item.authorUid
                            )
                        })
                    )
                );

                comments.sort(
                    (a, b) => a.createdAt - b.createdAt
                );

                return {
                    id: post.id,
                    text: post.text || "",
                    createdAt: post.createdAt || 0,
                    authorNickname,
                    likes: Object.keys(post.likes || {}).length,
                    likedByMe: Boolean(
                        req.commuter &&
                        post.likes?.[req.commuter.uid]
                    ),
                    comments: comments.slice(-30)
                };
            })
        );

        return res.json({
            success: true,
            posts: rows
        });

    } catch (error) {
        console.error("List community posts error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load community posts."
        });
    }
}

async function createPost(req, res) {
    const text = clean(req.body?.text, 1000);

    if (text.length < 2) {
        return res.status(400).json({
            success: false,
            message: "Post must contain at least 2 characters."
        });
    }

    try {
        const nickname = await requireNickname(req.commuter.uid);

        if (!nickname) {
            return res.status(403).json({
                success: false,
                message: "Set up your commuter nickname before publishing a post."
            });
        }

        const ref = database
            .ref("communityPosts")
            .push();

        await ref.set({
            text,
            createdAt: Date.now(),
            authorUid: req.commuter.uid,
            likes: {},
            comments: {}
        });

        return res.status(201).json({
            success: true,
            postId: ref.key
        });

    } catch (error) {
        console.error("Create community post error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to publish post."
        });
    }
}

async function toggleLike(req, res) {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid post ID."
        });
    }

    try {
        const nickname = await requireNickname(req.commuter.uid);

        if (!nickname) {
            return res.status(403).json({
                success: false,
                message: "Set up your commuter nickname before liking posts."
            });
        }

        const postRef = database.ref(
            `communityPosts/${req.params.postId}`
        );

        const postSnapshot = await postRef.once("value");

        if (!postSnapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const likeRef = postRef.child(
            `likes/${req.commuter.uid}`
        );

        const result = await likeRef.transaction(value =>
            value ? null : true
        );

        return res.json({
            success: true,
            liked: Boolean(result.snapshot.val())
        });

    } catch (error) {
        console.error("Community like error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update like."
        });
    }
}

async function addComment(req, res) {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid post ID."
        });
    }

    const text = clean(req.body?.text, 500);

    if (text.length < 1) {
        return res.status(400).json({
            success: false,
            message: "Comment cannot be empty."
        });
    }

    try {
        const nickname = await requireNickname(req.commuter.uid);

        if (!nickname) {
            return res.status(403).json({
                success: false,
                message: "Set up your commuter nickname before commenting."
            });
        }

        const postRef = database.ref(
            `communityPosts/${req.params.postId}`
        );

        const post = await postRef.once("value");

        if (!post.exists()) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const commentRef = postRef
            .child("comments")
            .push();

        await commentRef.set({
            text,
            createdAt: Date.now(),
            authorUid: req.commuter.uid
        });

        return res.status(201).json({
            success: true,
            commentId: commentRef.key
        });

    } catch (error) {
        console.error("Community comment error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to add comment."
        });
    }
}

module.exports = {
    listPosts,
    createPost,
    toggleLike,
    addComment
};
