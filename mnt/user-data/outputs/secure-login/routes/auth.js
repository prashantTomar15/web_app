// routes/auth.js

const express = require("express");
const bcrypt = require("bcrypt");
const speakeasy = require("speakeasy");
const qrcode = require("qrcode");
const rateLimit = require("express-rate-limit");
const { body, validationResult } = require("express-validator");

const { stmts } = require("../db");
const { requireAuth, requirePendingAuth } = require("../middleware/auth");

const router = express.Router();

const BCRYPT_COST_FACTOR = 12; // work factor - higher is slower/more resistant to brute force
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

// Slow down brute-force / credential-stuffing attempts against /login.
// This limits attempts per source IP; account-level lockout below is a
// second, independent layer that limits attempts per account.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many accounts created from this address. Try again later." },
});

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // Return only generic field/message pairs - never echo back raw input
    // or internal details.
    return res.status(400).json({ error: "Invalid input.", details: errors.array().map(e => ({ field: e.path, message: e.msg })) });
  }
  next();
}

// Password policy: at least 10 characters, one upper, one lower, one digit,
// one symbol. Deliberately does not cap max length harshly (bcrypt itself
// truncates at 72 bytes, which is fine for this use case).
const passwordRules = body("password")
  .isLength({ min: 10 }).withMessage("Password must be at least 10 characters.")
  .matches(/[a-z]/).withMessage("Password must include a lowercase letter.")
  .matches(/[A-Z]/).withMessage("Password must include an uppercase letter.")
  .matches(/[0-9]/).withMessage("Password must include a digit.")
  .matches(/[^A-Za-z0-9]/).withMessage("Password must include a symbol.");

// ---------------------------------------------------------------------------
// POST /api/register
// ---------------------------------------------------------------------------
router.post(
  "/register",
  registerLimiter,
  [
    body("email").isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    passwordRules,
  ],
  handleValidation,
  (req, res) => {
    const { email, password } = req.body;

    const existing = stmts.findByEmail.get(email);
    if (existing) {
      // Same generic message whether the account exists or the input was
      // otherwise invalid - avoids leaking which emails are registered.
      return res.status(409).json({ error: "Could not create account with those details." });
    }

    const passwordHash = bcrypt.hashSync(password, BCRYPT_COST_FACTOR);
    stmts.insertUser.run(email, passwordHash);

    return res.status(201).json({ message: "Account created. You can now log in." });
  }
);

// ---------------------------------------------------------------------------
// POST /api/login
//   Step 1 of login: verify email + password.
//   - If the account has no 2FA enabled, this fully logs the user in.
//   - If 2FA is enabled, this returns { twoFactorRequired: true } and the
//     session enters a "pending" state until /api/2fa/verify succeeds.
// ---------------------------------------------------------------------------
router.post(
  "/login",
  loginLimiter,
  [
    body("email").isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    body("password").notEmpty().withMessage("Password is required."),
  ],
  handleValidation,
  (req, res) => {
    const { email, password } = req.body;
    const user = stmts.findByEmail.get(email);

    // Constant-shaped response whether the user exists or not, to avoid
    // leaking account existence via timing/response differences.
    const genericError = { error: "Invalid email or password." };

    if (!user) {
      // Still do a dummy hash comparison so response time doesn't reveal
      // "no such user" vs "wrong password" via a timing side channel.
      bcrypt.compareSync(password, "$2b$12$invalidsaltinvalidsaltinvalidsO");
      return res.status(401).json(genericError);
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ error: "Account temporarily locked due to repeated failed attempts. Try again later." });
    }

    const passwordOk = bcrypt.compareSync(password, user.password_hash);
    if (!passwordOk) {
      stmts.recordFailedAttempt.run(user.id);
      const updated = stmts.findById.get(user.id);
      if (updated.failed_attempts >= MAX_FAILED_ATTEMPTS) {
        const lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
        stmts.lockUser.run(lockUntil, user.id);
      }
      return res.status(401).json(genericError);
    }

    stmts.resetFailedAttempts.run(user.id);

    if (user.totp_enabled) {
      // Password is correct, but 2FA still required. Regenerate the
      // session id here too, so an attacker who fixed a session before
      // login can't ride along even at this intermediate stage.
      req.session.regenerate((err) => {
        if (err) return res.status(500).json({ error: "Login failed. Try again." });
        req.session.pendingUserId = user.id;
        return res.json({ twoFactorRequired: true });
      });
      return;
    }

    // No 2FA - complete login now. Regenerating the session id on privilege
    // change (anonymous -> authenticated) prevents session fixation attacks.
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Login failed. Try again." });
      req.session.userId = user.id;
      req.session.fullyAuthenticated = true;
      return res.json({ message: "Logged in.", twoFactorRequired: false });
    });
  }
);

// ---------------------------------------------------------------------------
// POST /api/2fa/verify   (step 2 of login, only when 2FA is enabled)
// ---------------------------------------------------------------------------
router.post(
  "/2fa/verify",
  requirePendingAuth,
  [body("token").isLength({ min: 6, max: 6 }).isNumeric().withMessage("Enter the 6-digit code.")],
  handleValidation,
  (req, res) => {
    const user = stmts.findById.get(req.session.pendingUserId);
    if (!user || !user.totp_enabled) {
      return res.status(400).json({ error: "No 2FA setup found for this account." });
    }

    const verified = speakeasy.totp.verify({
      secret: user.totp_secret,
      encoding: "base32",
      token: req.body.token,
      window: 1, // allow the previous/next 30s step for clock drift
    });

    if (!verified) {
      return res.status(401).json({ error: "Invalid authentication code." });
    }

    const pendingId = req.session.pendingUserId;
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Login failed. Try again." });
      req.session.userId = pendingId;
      req.session.fullyAuthenticated = true;
      return res.json({ message: "Logged in." });
    });
  }
);

// ---------------------------------------------------------------------------
// POST /api/2fa/setup   (authenticated - begin enabling 2FA)
// ---------------------------------------------------------------------------
router.post("/2fa/setup", requireAuth, async (req, res) => {
  const secret = speakeasy.generateSecret({
    name: `SecureLoginApp (${req.session.userId})`,
  });

  stmts.setTotpSecret.run(secret.base32, req.session.userId);

  try {
    const qrDataUrl = await qrcode.toDataURL(secret.otpauth_url);
    return res.json({ secret: secret.base32, qrCode: qrDataUrl });
  } catch (err) {
    return res.status(500).json({ error: "Could not generate 2FA setup." });
  }
});

// ---------------------------------------------------------------------------
// POST /api/2fa/confirm   (authenticated - confirm setup with one live code)
// ---------------------------------------------------------------------------
router.post(
  "/2fa/confirm",
  requireAuth,
  [body("token").isLength({ min: 6, max: 6 }).isNumeric().withMessage("Enter the 6-digit code.")],
  handleValidation,
  (req, res) => {
    const user = stmts.findById.get(req.session.userId);
    if (!user.totp_secret) {
      return res.status(400).json({ error: "Start 2FA setup first." });
    }

    const verified = speakeasy.totp.verify({
      secret: user.totp_secret,
      encoding: "base32",
      token: req.body.token,
      window: 1,
    });

    if (!verified) {
      return res.status(401).json({ error: "Invalid code. Try again." });
    }

    stmts.enableTotp.run(user.id);
    return res.json({ message: "Two-factor authentication enabled." });
  }
);

// ---------------------------------------------------------------------------
// POST /api/2fa/disable   (authenticated)
// ---------------------------------------------------------------------------
router.post("/2fa/disable", requireAuth, (req, res) => {
  stmts.disableTotp.run(req.session.userId);
  return res.json({ message: "Two-factor authentication disabled." });
});

// ---------------------------------------------------------------------------
// GET /api/me
// ---------------------------------------------------------------------------
router.get("/me", requireAuth, (req, res) => {
  const user = stmts.findById.get(req.session.userId);
  if (!user) return res.status(401).json({ error: "Not authenticated." });
  return res.json({
    email: user.email,
    twoFactorEnabled: !!user.totp_enabled,
  });
});

// ---------------------------------------------------------------------------
// POST /api/logout
// ---------------------------------------------------------------------------
router.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    res.clearCookie("connect.sid");
    if (err) return res.status(500).json({ error: "Logout failed." });
    return res.json({ message: "Logged out." });
  });
});

module.exports = router;
