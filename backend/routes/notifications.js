const express = require("express");
const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const { auth, requireRole } = require("../middleware/auth");
const { dispatchNotification } = require("../services/notificationDispatcher");

const router = express.Router();

function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}

router.use(auth);

router.get("/", async (req, res) => {
  try {
    const filter =
      req.user.role === "admin"
        ? { targetRole: { $in: ["all", "admin"] } }
        : {
            $or: [
              { targetRole: "all" },
              { targetRole: "resident", targetUserId: req.user.id },
            ],
          };

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(notifications);
  } catch (err) {
    console.error("List notifications error:", err);
    res
      .status(500)
      .json({ message: "Could not load notifications right now." });
  }
});

router.post("/broadcast", requireRole("admin"), async (req, res) => {
  try {
    const title = asText(req.body.title);
    const message = asText(req.body.message);
    const sendExternal = Boolean(req.body.sendExternal);

    if (!title || title.length > 100) {
      return res
        .status(400)
        .json({ message: "Please enter a title (up to 100 characters)." });
    }
    if (!message || message.length > 1000) {
      return res
        .status(400)
        .json({ message: "Please enter a message (up to 1000 characters)." });
    }

    const notification = await dispatchNotification({
      io: req.app.get("io"),
      title,
      message,
      type: "advisory",
      targetRole: "all",
      // Keep external email/SMS off unless the admin explicitly checks it on a broadcast
      allowExternal: sendExternal,
    });

    res.status(201).json(notification);
  } catch (err) {
    console.error("Broadcast error:", err);
    res
      .status(500)
      .json({ message: "Could not send the announcement right now." });
  }
});

router.patch("/:id/read", async (req, res) => {
  try {
    if (!mongoose.Types.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID." });
    }

    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readBy: req.user.id } },
      { new: true },
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found." });
    }

    req.app.get("io")?.to(`user:${req.user.id}`).emit("notification:read", {
      id: notification._id,
      userId: req.user.id,
    });

    res.json(notification);
  } catch (err) {
    console.error("Mark notification read error:", err);
    res
      .status(500)
      .json({ message: "Could not update notification right now." });
  }
});

module.exports = router;
