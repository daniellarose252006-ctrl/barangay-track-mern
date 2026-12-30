const nodemailer = require("nodemailer");

function getTransporter() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
}

async function sendGmailAlert({ to, subject, text, html }) {
  const transporter = getTransporter();
  if (!transporter) {
    throw new Error("Missing EMAIL_USER or EMAIL_PASS environment variables.");
  }

  return transporter.sendMail({
    from: `"Barangay Track" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendGmailAlert };
