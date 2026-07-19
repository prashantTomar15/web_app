// server.js

require("dotenv").config();

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");

const authRoutes = require("./routes/auth");

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.includes("replace-this")) {
  console.warn(
    "[WARN] SESSION_SECRET is not set to a real secret. Copy .env.example to " +
    ".env and set a long random SESSION_SECRET before deploying."
  );
}

// Security headers (CSP, X-Frame-Options, X-Content-Type-Options, etc).
app.use(helmet());

// If you put this behind a reverse proxy (nginx, a load balancer, etc.)
// and want "secure" cookies to work correctly, uncomment:
// app.set("trust proxy", 1);

app.use(express.json({ limit: "20kb" })); // small limit - login/register payloads are tiny

// --- CORS ---
// Only needed if the frontend is served from a different origin than this
// API (e.g. a React dev server on :5173 talking to this API on :3000).
// If you serve the built frontend from this same Express app, you can
// remove this block entirely.
const ALLOWED_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.header("Access-Control-Allow-Credentials", "true");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// --- Session cookie configuration ---
// NOTE: the default MemoryStore used here is fine for local development
// only - it leaks memory and won't work across multiple server processes.
// For production, plug in a real store, e.g. connect-sqlite3 or
// connect-redis, passed as the `store` option below.
app.use(
  session({
    name: "sid",
    secret: process.env.SESSION_SECRET || "dev-only-insecure-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,           // not readable via JS - blunts XSS cookie theft
      secure: isProduction,     // only sent over HTTPS in production
      sameSite: "lax",          // baseline CSRF protection for top-level navigation
      maxAge: 1000 * 60 * 60 * 2, // 2 hours
    },
  })
);

app.use("/api", authRoutes);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Generic error handler - never leak stack traces or internals to clients.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong." });
});

app.listen(PORT, () => {
  console.log(`Secure login API listening on http://localhost:${PORT}`);
});
