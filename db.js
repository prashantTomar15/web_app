// db.js
//
// All queries here use better-sqlite3's parameterized statements
// (the "?" placeholders below). Never build SQL by concatenating or
// template-literal-interpolating user input into a query string - that
// is what opens the door to SQL injection. Parameterized queries send
// the SQL and the data separately, so user input is always treated as
// data, never as executable SQL.

const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const DB_PATH = process.env.DB_PATH || "./data/app.db";

// Make sure the data directory exists.
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    email          TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    totp_secret    TEXT,               -- base32 TOTP secret, set once 2FA setup begins
    totp_enabled   INTEGER NOT NULL DEFAULT 0, -- 0 = disabled, 1 = enabled (confirmed)
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until   TEXT,               -- ISO timestamp; NULL if not locked
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// --- Prepared statements (compiled once, reused - also parameterized) ---

const stmts = {
  insertUser: db.prepare(
    "INSERT INTO users (email, password_hash) VALUES (?, ?)"
  ),
  findByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
  findById: db.prepare("SELECT * FROM users WHERE id = ?"),
  setTotpSecret: db.prepare(
    "UPDATE users SET totp_secret = ? WHERE id = ?"
  ),
  enableTotp: db.prepare(
    "UPDATE users SET totp_enabled = 1 WHERE id = ?"
  ),
  disableTotp: db.prepare(
    "UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?"
  ),
  recordFailedAttempt: db.prepare(
    "UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = ?"
  ),
  resetFailedAttempts: db.prepare(
    "UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?"
  ),
  lockUser: db.prepare(
    "UPDATE users SET locked_until = ? WHERE id = ?"
  ),
};

module.exports = { db, stmts };
