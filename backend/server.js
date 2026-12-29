require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const authRoutes = require("./routes/auth");
const incidentRoutes = require("./routes/incidents");
const notificationRoutes = require("./routes/notifications");

if (!process.env.JWT_SECRET || !process.env.MONGO_URI) {
  console.error("JWT_SECRET and MONGO_URI must be set in backend/.env");
  process.exit(1);
}

// CLIENT_URL can hold one URL or a comma-separated list (e.g. your Vercel domain + preview domain).
const allowedOrigins = [
  ...(process.env.CLIENT_URL || "").split(","),
  "http://localhost:5173",
  "http://localhost:5174",
]
  .map((url) => url.trim().replace(/\/$/, ""))
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header (curl, health checks, server-to-server) are allowed.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
};

const app = express();
const server = http.createServer(app);

const io = new Server(server, { cors: corsOptions });

io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token) return next(new Error("Unauthorized"));
  try {
    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.user.id}`);
  if (socket.user.role === "admin") {
    socket.join("admins");
    socket.join("role:admin");
  }

  socket.on("join-tracking", (code) => {
    if (code) socket.join(`track:${String(code).trim()}`);
  });
});

app.set("io", io);
app.use(cors(corsOptions));
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "Barangay Track API" });
});

app.use("/api/auth", authRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found." });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res
    .status(err.status || 500)
    .json({ message: err.message || "Server error." });
});

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("Connected to MongoDB");
    if (process.env.SEED_ON_START === "true") {
      await require("./seed").seedDemoUsers();
    }
    server.listen(PORT, () => {
      console.log(`Barangay Track API running on port ${PORT}`);
      console.log(`Allowed origins: ${allowedOrigins.join(", ")}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
