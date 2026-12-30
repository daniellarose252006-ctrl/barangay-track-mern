const { sendGmailAlert } = require("../utils/mailer");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PH_MOBILE_PATTERN = /^(09\d{9}|639\d{9})$/;

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, fullName: user.fullName },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );
}

function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizePhPhone(raw = "") {
  const digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("09") && digits.length === 11)
    return `63${digits.slice(1)}`;
  if (digits.startsWith("639") && digits.length === 12) return digits;
  return null;
}

// Resident self-registration only. Staff accounts are created by the seeder or a database admin.
router.post("/register", async (req, res) => {
  try {
    const fullName = asText(req.body.fullName);
    const email = asText(req.body.email).toLowerCase();
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const purok = asText(req.body.purok) || "Purok 1";
    const phone = asText(req.body.phone);

    if (!fullName || fullName.length > 100) {
      return res.status(400).json({
        message: "Please enter your full name (up to 100 characters).",
      });
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 120) {
      return res
        .status(400)
        .json({ message: "Please enter a valid email address." });
    }
    if (password.length < 8 || password.length > 128) {
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters long." });
    }
    if (purok.length > 60 || phone.length > 30) {
      return res
        .status(400)
        .json({ message: "Purok or phone number is too long." });
    }

    const normalizedPhone = phone ? normalizePhPhone(phone) : "";
    if (phone && !normalizedPhone) {
      return res.status(400).json({
        message: "Please enter a valid PH mobile number (e.g. 09XX XXX XXXX).",
      });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        message:
          "An account with this email already exists. Please log in instead.",
      });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName,
      email,
      password: hashed,
      role: "resident",
      purok,
      phone: normalizedPhone,
    });
    if (user.email) {
      Promise.resolve(
        sendGmailAlert({
          to: user.email,
          subject: "Welcome to Barangay Track",
          text: `Hi ${user.fullName}, your account is ready. You will receive email alerts here for report updates.`,
          html: `<p>Hi ${user.fullName || "Resident"},</p>
             <p>Your <strong>Barangay Track</strong> account has been created.</p>
             <p>You will receive real-time email alerts at this address whenever your reports or barangay advisories update.</p>`,
        }),
      ).catch((err) => {
        console.error("Registration email alert failed:", err);
      });
    }
    res.status(201).json({ token: signToken(user), user: user.toJSON() });
  } catch (err) {
    console.error("Register error:", err);
    res
      .status(500)
      .json({ message: "Something went wrong while creating your account." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const email = asText(req.body.email).toLowerCase();
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const role = req.body.role === "admin" ? "admin" : "resident";

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Please enter your email and password." });
    }

    const user = await User.findOne({ email }).select("+password");
    const passwordOk = user
      ? await bcrypt.compare(password, user.password)
      : false;
    if (!user || !passwordOk) {
      return res.status(401).json({ message: "Incorrect email or password." });
    }

    if (user.role !== role) {
      const correctTab = user.role === "admin" ? "Barangay Staff" : "Resident";
      return res.status(403).json({
        message: `This is a ${correctTab} account. Please use the "${correctTab}" tab to log in.`,
      });
    }

    res.json({ token: signToken(user), user: user.toJSON() });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Something went wrong while logging in." });
  }
});

router.get("/me", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "Account not found." });
    res.json({ user: user.toJSON() });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ message: "Could not load your profile." });
  }
});

router.patch("/me/preferences", auth, async (req, res) => {
  try {
    const updates = {};

    if (req.body.phone !== undefined) {
      const rawPhone = asText(req.body.phone);
      if (!rawPhone) {
        updates.phone = "";
        updates["notificationPrefs.phoneVerified"] = false;
      } else {
        const normalized = normalizePhPhone(rawPhone);
        if (!normalized || !PH_MOBILE_PATTERN.test(normalized)) {
          return res.status(400).json({
            message: "Please enter a valid PH mobile number (09XXXXXXXXX).",
          });
        }
        updates.phone = normalized;
        updates["notificationPrefs.phoneVerified"] = false;
      }
    }

    if (
      req.body.notificationPrefs &&
      typeof req.body.notificationPrefs === "object"
    ) {
      const prefs = req.body.notificationPrefs;
      if (typeof prefs.inApp === "boolean")
        updates["notificationPrefs.inApp"] = prefs.inApp;
      if (typeof prefs.email === "boolean")
        updates["notificationPrefs.email"] = prefs.email;
      if (typeof prefs.sms === "boolean")
        updates["notificationPrefs.sms"] = prefs.sms;
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true },
    );
    if (!user) return res.status(404).json({ message: "Account not found." });

    res.json({ user: user.toJSON() });
  } catch (err) {
    console.error("Update preferences error:", err);
    res.status(500).json({ message: "Could not save your alert preferences." });
  }
});

module.exports = router;
