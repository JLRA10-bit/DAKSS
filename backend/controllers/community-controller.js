const { database } = require("../config/firebase-admin");
const MAX_POSTS = 100;
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validId = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);

async function listPosts(req, res) {
    try {
        const snap = await database.ref("communityPosts").once("value");
        const rows = Object.entries(snap.val() || {}).map(([id, post]) => ({
            id, text: post.text || "", createdAt: post.createdAt || 0,
            likes: Object.keys(post.likes || {}).length,
            likedByMe: Boolean(req.commuter && post.likes?.[req.commuter.uid]),
            comments: Object.entries(post.comments || {}).map(([commentId, item]) => ({
                id: commentId, text: item.text || "", createdAt: item.createdAt || 0
            })).sort((a, b) => a.createdAt - b.createdAt).slice(-30)
        })).sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_POSTS);
        return res.json({ success: true, posts: rows });
    } catch (error) {
        console.error("List community posts error:", error);
        return res.status(500).json({ success: false, message: "Unable to load community posts." });
    }
}

async function createPost(req, res) {
    const text = clean(req.body?.text, 1000);
    if (text.length < 2) return res.status(400).json({ success: false, message: "Post must contain at least 2 characters." });
    try {
        const ref = database.ref("communityPosts").push();
        await ref.set({ text, createdAt: Date.now(), authorUid: req.commuter.uid, likes: {}, comments: {} });
        return res.status(201).json({ success: true, postId: ref.key });
    } catch (error) {
        console.error("Create community post error:", error);
        return res.status(500).json({ success: false, message: "Unable to publish post." });
    }
}

async function toggleLike(req, res) {
    if (!validId(req.params.postId)) return res.status(400).json({ success: false, message: "Invalid post ID." });
    try {
        const ref = database.ref(`communityPosts/${req.params.postId}/likes/${req.commuter.uid}`);
        const result = await ref.transaction(value => value ? null : true);
        return res.json({ success: true, liked: Boolean(result.snapshot.val()) });
    } catch (error) {
        console.error("Community like error:", error);
        return res.status(500).json({ success: false, message: "Unable to update like." });
    }
}

async function addComment(req, res) {
    if (!validId(req.params.postId)) return res.status(400).json({ success: false, message: "Invalid post ID." });
    const text = clean(req.body?.text, 500);
    if (text.length < 1) return res.status(400).json({ success: false, message: "Comment cannot be empty." });
    try {
        const postRef = database.ref(`communityPosts/${req.params.postId}`);
        const post = await postRef.once("value");
        if (!post.exists()) return res.status(404).json({ success: false, message: "Post not found." });
        const comment = postRef.child("comments").push();
        await comment.set({ text, createdAt: Date.now(), authorUid: req.commuter.uid });
        return res.status(201).json({ success: true, commentId: comment.key });
    } catch (error) {
        console.error("Community comment error:", error);
        return res.status(500).json({ success: false, message: "Unable to add comment." });
    }
}

module.exports = { listPosts, createPost, toggleLike, addComment };
