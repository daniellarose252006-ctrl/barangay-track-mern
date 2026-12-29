const express = require("express");
const mongoose = require("mongoose");
const Incident = require("../models/Incident");
const { auth, requireRole } = require("../middleware/auth");
const { dispatchNotification } = require("../services/notificationDispatcher");

const { CATEGORIES, STATUSES } = Incident;
const router = express.Router();

function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}

router.use(auth);

router.get("/", async (req, res) => {
  try {
    const filter = req.user.role === "admin" ? {} : { residentId: req.user.id };
    const incidents = await Incident.find(filter)
      .sort({ createdAt: -1 })
      .limit(200);
    res.json(incidents);
  } catch (err) {
    console.error("List incidents error:", err);
    res.status(500).json({ message: "Could not load reports right now." });
  }
});

router.post("/", requireRole("resident"), async (req, res) => {
  try {
    const category = asText(req.body.category);
    const location = asText(req.body.location);
    const description = asText(req.body.description);

    if (!CATEGORIES.includes(category)) {
      return res
        .status(400)
        .json({ message: "Please choose a valid problem type." });
    }
    if (!location || location.length > 120) {
      return res
        .status(400)
        .json({ message: "Please enter the location (up to 120 characters)." });
    }
    if (!description || description.length > 1000) {
      return res.status(400).json({
        message: "Please describe the problem (up to 1000 characters).",
      });
    }

    const incident = await Incident.create({
      residentId: req.user.id,
      residentName: req.user.fullName,
      category,
      location,
      description,
    });

    const io = req.app.get("io");
    const residentRoom = `user:${req.user.id.toString()}`;

    // Keep new-report alerts in-app/Socket.io so admins aren't spammed with SMS on every submission
    const notification = await dispatchNotification({
      io,
      title: `New report: ${category}`,
      message: `${req.user.fullName} reported a problem at ${location}.`,
      type: "report",
      targetRole: "admin",
      referenceId: incident._id,
      referenceCode: incident.trackingCode || null,
      allowExternal: false,
    });

    io.to("admins").to(residentRoom).emit("incident:created", incident);
    io.to("admins").emit("notification:new", notification);

    res.status(201).json(incident);
  } catch (err) {
    console.error("Create incident error:", err);
    res
      .status(500)
      .json({ message: "Could not submit your report right now." });
  }
});

router.patch("/:id", requireRole("admin"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid report ID." });
    }

    const updates = {};
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) {
        return res.status(400).json({ message: "Invalid status." });
      }
      updates.status = req.body.status;
    }
    if (req.body.assignedTanod !== undefined) {
      const tanod = asText(req.body.assignedTanod);
      if (!tanod || tanod.length > 60) {
        return res
          .status(400)
          .json({ message: "Please enter a valid tanod name or team." });
      }
      updates.assignedTanod = tanod;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "Nothing to update." });
    }

    const incident = await Incident.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!incident) {
      return res.status(404).json({ message: "Report not found." });
    }

    const io = req.app.get("io");
    const residentRoom = `user:${incident.residentId.toString()}`;
    const assignedText = incident.assignedTanod || "Unassigned";

    // Triggers Socket.io + Email + SMS (for type: 'status') using the resident's User record
    const notification = await dispatchNotification({
      io,
      title: `Your report is now ${incident.status}`,
      message: `Your "${incident.category}" report at ${incident.location} is ${incident.status}. Assigned: ${assignedText}.`,
      type: "status",
      targetRole: "resident",
      targetUserId: incident.residentId,
      referenceId: incident._id,
      referenceCode: incident.trackingCode || null,
      allowExternal: true,
    });

    io.to("admins").to(residentRoom).emit("incident:updated", incident);
    io.to(residentRoom).emit("notification:new", notification);

    res.json(incident);
  } catch (err) {
    console.error("Update incident error:", err);
    res
      .status(500)
      .json({ message: "Could not update this report right now." });
  }
});

module.exports = router;
