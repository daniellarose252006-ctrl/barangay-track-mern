const nodemailer = require("nodemailer");
const User = require("../models/User");
const Notification = require("../models/Notification");

function normalizePhPhone(raw = "") {
  const digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("09") && digits.length === 11)
    return `63${digits.slice(1)}`;
  if (digits.startsWith("639") && digits.length === 12) return digits;
  return null;
}

const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

async function sendEmail({ to, subject, text }) {
  const info = await mailer.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
  });
  return info.messageId || null;
}

async function sendSms({ phone, message }) {
  const normalized = normalizePhPhone(phone);
  if (!normalized) throw new Error("Invalid PH mobile number");
  if (!process.env.SEMAPHORE_API_KEY)
    throw new Error("Missing SEMAPHORE_API_KEY");

  const res = await fetch("https://api.semaphore.co/api/v4/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apikey: process.env.SEMAPHORE_API_KEY,
      number: normalized,
      message,
      sendername: process.env.SEMAPHORE_SENDER || "BarangayTrack",
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `SMS HTTP ${res.status}`);
  const first = Array.isArray(data) ? data[0] : data;
  return first?.message_id ? String(first.message_id) : null;
}

/**
 * Creates a Notification, emits Socket.io events for real-time UI sync,
 * and dispatches Email/SMS when enabled (recommended for targeted/status alerts).
 */
async function dispatchNotification({
  io,
  title,
  message,
  type = "advisory",
  targetRole = "all",
  targetUserId = null,
  referenceId = null,
  referenceCode = null,
  allowExternal = type === "status", // guards mass advisories from burning SMS credits
}) {
  let user = null;
  if (targetUserId) {
    user = await User.findById(targetUserId)
      .select("email phone role purok notificationPrefs")
      .lean();
  }

  const recipientEmail = user?.email || null;
  const recipientPhone = normalizePhPhone(user?.phone) || null;

  const emailEnabled =
    allowExternal &&
    Boolean(recipientEmail) &&
    (user?.notificationPrefs?.email ?? true);

  const smsEnabled =
    allowExternal &&
    Boolean(recipientPhone) &&
    (user?.notificationPrefs?.sms ?? true);

  const notification = await Notification.create({
    title,
    message,
    type,
    targetRole,
    targetUserId: user?._id || targetUserId || null,
    referenceId,
    referenceCode,
    recipientEmail,
    recipientPhone,
    channels: {
      inApp: true,
      email: {
        enabled: emailEnabled,
        status: emailEnabled ? "queued" : "skipped",
      },
      sms: { enabled: smsEnabled, status: smsEnabled ? "queued" : "skipped" },
    },
  });

  // 1. Real-time in-app sync across devices
  if (io) {
    const payload = notification.toObject();
    if (notification.targetUserId) {
      io.to(`user:${notification.targetUserId}`).emit(
        "notification:new",
        payload,
      );
    } else if (notification.targetRole === "all") {
      io.emit("notification:new", payload);
    } else {
      io.to(`role:${notification.targetRole}`).emit(
        "notification:new",
        payload,
      );
    }

    if (referenceCode) {
      io.to(`track:${referenceCode}`).emit("status-updated", payload);
    }
  }

  // 2. External Email & SMS delivery (non-blocking to caller, persisted to MongoDB)
  const jobs = [];

  if (emailEnabled) {
    jobs.push(
      sendEmail({
        to: recipientEmail,
        subject: `[BarangayTrack] ${title}`,
        text: `${message}${referenceCode ? `\nTracking Code: ${referenceCode}` : ""}`,
      })
        .then((msgId) => {
          notification.channels.email.status = "sent";
          notification.channels.email.providerMessageId = msgId;
          notification.channels.email.sentAt = new Date();
          notification.channels.email.error = null;
        })
        .catch((err) => {
          notification.channels.email.status = "failed";
          notification.channels.email.error = err.message;
        }),
    );
  }

  if (smsEnabled) {
    jobs.push(
      sendSms({
        phone: recipientPhone,
        message: `BarangayTrack: ${title} - ${message}`.slice(0, 300),
      })
        .then((msgId) => {
          notification.channels.sms.status = "sent";
          notification.channels.sms.providerMessageId = msgId;
          notification.channels.sms.sentAt = new Date();
          notification.channels.sms.error = null;
        })
        .catch((err) => {
          notification.channels.sms.status = "failed";
          notification.channels.sms.error = err.message;
        }),
    );
  }

  if (jobs.length) {
    await Promise.allSettled(jobs);
    await notification.save();
  }

  return notification;
}

module.exports = { dispatchNotification, normalizePhPhone };
