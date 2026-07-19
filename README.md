# Secure Login System

A small full-stack auth system: Express + SQLite backend, React frontend.

## Features

- **Password hashing** - bcrypt, cost factor 12. Passwords are never stored
  or logged in plaintext.
- **SQL injection protection** - every query in `db.js` is a parameterized
  prepared statement (`better-sqlite3`). User input is never concatenated
  into SQL strings.
- **Input validation** - `express-validator` enforces a real email format
  and a password policy (10+ chars, upper/lower/digit/symbol) on the server
  (never trust client-side validation alone).
- **Session management** - `express-session` with `httpOnly`, `sameSite=lax`
  cookies, session regeneration on login (prevents session fixation), and a
  proper `/logout` that destroys the session server-side.
- **Brute-force protection** - two layers: per-IP rate limiting on
  `/login` and `/register`, plus per-account lockout after 5 failed
  attempts (15 minute cooldown).
- **Optional 2FA** - TOTP (Google Authenticator-compatible) via `speakeasy`,
  with QR code setup via `qrcode`. Enforced as a required second step
  during login once a user turns it on.
- **Generic error messages** - login failures don't reveal whether the
  email exists; a dummy bcrypt comparison keeps response timing consistent
  either way.
- **Security headers** - `helmet` sets sane defaults (CSP, no-sniff, etc).

## Project layout

```
secure-login/
  server.js           entry point - security middleware, session config
  db.js                SQLite schema + parameterized prepared statements
  middleware/auth.js   requireAuth / requirePendingAuth guards
  routes/auth.js       /register /login /logout /2fa/* /me
  client/LoginApp.jsx  React UI: login, register, 2FA, dashboard
  .env.example         copy to .env and fill in real values
```

## Setup

```bash
cd secure-login
npm install
cp .env.example .env
# Edit .env: set a real SESSION_SECRET
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
npm start
```

The API runs on `http://localhost:3000` by default. `data/app.db` (SQLite)
is created automatically on first run.

### Frontend

`client/LoginApp.jsx` is a plain React component (uses `lucide-react` for
icons). Drop it into any React project that has Tailwind configured, e.g.:

```bash
npm install lucide-react
```

It talks to the API at the `API_BASE` constant near the top of the file -
change it if your API isn't on `http://localhost:3000/api`. It sends
`credentials: "include"` on every request so the session cookie round-trips
correctly; if your frontend and API run on different origins in dev, make
sure `CLIENT_ORIGIN` in `.env` matches your frontend's dev server URL.

## API reference

| Method | Path             | Auth required | Purpose                          |
|--------|------------------|---------------|-----------------------------------|
| POST   | /api/register    | no            | Create an account                 |
| POST   | /api/login       | no            | Step 1: email + password          |
| POST   | /api/2fa/verify  | pending login | Step 2: TOTP code (if 2FA is on)  |
| POST   | /api/2fa/setup   | yes           | Begin 2FA setup, returns QR code  |
| POST   | /api/2fa/confirm | yes           | Confirm setup with one live code  |
| POST   | /api/2fa/disable | yes           | Turn 2FA off                      |
| GET    | /api/me          | yes           | Current session's user info       |
| POST   | /api/logout      | no            | Destroy the session                |

## Before deploying this for real

This is a solid educational/starter implementation, not a finished
production system. Before shipping it:

- **Session store**: swap the default in-memory session store for a real
  one (`connect-sqlite3`, `connect-redis`, etc) - the in-memory store
  leaks memory and doesn't work across multiple server processes.
- **HTTPS**: set `NODE_ENV=production` and terminate TLS in front of this
  (nginx, a load balancer, or your platform's built-in HTTPS) so the
  `secure` cookie flag actually does something.
- **Email verification**: this starter doesn't verify email ownership at
  signup - add a verification link before treating an account as active,
  if that matters for your use case.
- **Password reset flow**: not included here - implement one carefully
  (single-use, short-lived, cryptographically random tokens sent by email;
  never let a "reset" endpoint reveal whether an email is registered).
- **Argon2 instead of bcrypt**: bcrypt is fine and battle-tested, but if
  you want Argon2id instead, swap in the `argon2` npm package - the
  password-check logic in `routes/auth.js` is isolated to a couple of
  lines, so it's a small change.
- **Audit logging**: consider logging login successes/failures (without
  logging passwords or tokens) for incident response.
- **CSRF**: `sameSite=lax` cookies cover most cases, but if you add
  state-changing GET routes or need cross-site form posts, add a proper
  CSRF token (e.g. `csrf-csrf` or double-submit cookie pattern).

## A note on testing this yourself

This code hasn't been run end-to-end in the environment that generated it
(no network access to install npm packages there), but every file has been
syntax-checked. Run `npm install && npm start` locally and try the full
register -> login -> enable 2FA -> logout -> login-with-2FA flow before
relying on it.
