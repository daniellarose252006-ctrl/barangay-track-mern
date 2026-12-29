const mongoose = require("mongoose");

function normalizePhPhone(raw = "") {
  const digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("09") && digits.length === 11)
    return `63${digits.slice(1)}`;
  if (digits.startsWith("639") && digits.length === 12) return digits;
  return null;
}

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ["resident", "admin"], default: "resident" },
    purok: { type: String, default: "Purok 1", trim: true, maxlength: 60 },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
      set: (val) => {
        if (!val) return "";
        return normalizePhPhone(val) || String(val).trim();
      },
    },
    notificationPrefs: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      emailVerified: { type: Boolean, default: false },
      phoneVerified: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("User", userSchema);
