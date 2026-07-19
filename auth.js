// middleware/auth.js

function requireAuth(req, res, next) {
  if (req.session && req.session.userId && req.session.fullyAuthenticated) {
    return next();
  }
  return res.status(401).json({ error: "Not authenticated." });
}

// Used for the narrow window between "password verified" and "2FA verified"
// during a 2FA login flow - lets the /2fa/verify endpoint see who is
// mid-login without granting full access to protected routes.
function requirePendingAuth(req, res, next) {
  if (req.session && req.session.pendingUserId) {
    return next();
  }
  return res.status(401).json({ error: "No pending login." });
}

module.exports = { requireAuth, requirePendingAuth };
