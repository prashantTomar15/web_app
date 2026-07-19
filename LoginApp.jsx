import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, ShieldAlert, Lock, Mail, LogOut, KeyRound, QrCode } from "lucide-react";

// Point this at wherever the Express API from server.js is running.
// Requests use { credentials: "include" } so the session cookie is sent.
const API_BASE = "http://localhost:3000/api";

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Request failed.");
    err.details = data.details;
    throw err;
  }
  return data;
}

function FieldError({ children }) {
  if (!children) return null;
  return <p className="text-xs text-red-600 mt-1">{children}</p>;
}

function Banner({ tone = "error", children }) {
  if (!children) return null;
  const styles =
    tone === "error"
      ? "bg-red-50 border-red-200 text-red-700"
      : "bg-emerald-50 border-emerald-200 text-emerald-700";
  return (
    <div className={`border rounded-md px-3 py-2 text-sm mb-4 ${styles}`}>
      {children}
    </div>
  );
}

function Card({ children }) {
  return (
    <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-sm p-6">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Login form (step 1: email + password)
// ---------------------------------------------------------------------------
function LoginForm({ onLoggedIn, onNeeds2FA, onSwitchToRegister }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api("/login", { method: "POST", body: { email, password } });
      if (data.twoFactorRequired) {
        onNeeds2FA();
      } else {
        onLoggedIn();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <Lock size={20} className="text-slate-700" />
        <h1 className="text-lg font-semibold text-slate-900">Sign in</h1>
      </div>

      <Banner>{error}</Banner>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="text-sm text-slate-600 mb-1 block">Email</label>
          <div className="flex items-center border border-slate-300 rounded-md px-3 py-2 focus-within:ring-2 focus-within:ring-slate-400">
            <Mail size={16} className="text-slate-400 mr-2" />
            <input
              type="email"
              required
              autoComplete="email"
              className="w-full outline-none text-sm"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="text-sm text-slate-600 mb-1 block">Password</label>
          <div className="flex items-center border border-slate-300 rounded-md px-3 py-2 focus-within:ring-2 focus-within:ring-slate-400">
            <KeyRound size={16} className="text-slate-400 mr-2" />
            <input
              type="password"
              required
              autoComplete="current-password"
              className="w-full outline-none text-sm"
              placeholder="********"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-slate-900 text-white text-sm font-medium rounded-md py-2 hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="text-sm text-slate-500 mt-4 text-center">
        No account?{" "}
        <button className="text-slate-900 font-medium underline" onClick={onSwitchToRegister}>
          Create one
        </button>
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Registration form
// ---------------------------------------------------------------------------
function RegisterForm({ onRegistered, onSwitchToLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      await api("/register", { method: "POST", body: { email, password } });
      setSuccess("Account created. You can now sign in.");
      setTimeout(onRegistered, 1200);
    } catch (err) {
      const detail = err.details && err.details[0] ? err.details[0].message : null;
      setError(detail || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <ShieldCheck size={20} className="text-slate-700" />
        <h1 className="text-lg font-semibold text-slate-900">Create account</h1>
      </div>

      <Banner>{error}</Banner>
      <Banner tone="success">{success}</Banner>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="text-sm text-slate-600 mb-1 block">Email</label>
          <input
            type="email"
            required
            autoComplete="email"
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label className="text-sm text-slate-600 mb-1 block">Password</label>
          <input
            type="password"
            required
            autoComplete="new-password"
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="At least 10 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-slate-400 mt-1">
            10+ characters, with upper, lower, digit, and symbol.
          </p>
        </div>

        <div>
          <label className="text-sm text-slate-600 mb-1 block">Confirm password</label>
          <input
            type="password"
            required
            autoComplete="new-password"
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-slate-900 text-white text-sm font-medium rounded-md py-2 hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create account"}
        </button>
      </form>

      <p className="text-sm text-slate-500 mt-4 text-center">
        Already registered?{" "}
        <button className="text-slate-900 font-medium underline" onClick={onSwitchToLogin}>
          Sign in
        </button>
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 2FA code entry (step 2 of login, only when the account has 2FA enabled)
// ---------------------------------------------------------------------------
function TwoFactorForm({ onVerified, onCancel }) {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api("/2fa/verify", { method: "POST", body: { token } });
      onVerified();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <ShieldAlert size={20} className="text-slate-700" />
        <h1 className="text-lg font-semibold text-slate-900">Two-factor code</h1>
      </div>

      <p className="text-sm text-slate-500 mb-4">
        Enter the 6-digit code from your authenticator app.
      </p>

      <Banner>{error}</Banner>

      <form onSubmit={submit} className="space-y-4">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          required
          autoFocus
          className="w-full border border-slate-300 rounded-md px-3 py-2 text-center text-lg tracking-[0.5em] outline-none focus:ring-2 focus:ring-slate-400"
          placeholder="000000"
          value={token}
          onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
        />
        <button
          type="submit"
          disabled={loading || token.length !== 6}
          className="w-full bg-slate-900 text-white text-sm font-medium rounded-md py-2 hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="w-full text-sm text-slate-500 underline"
        >
          Back to sign in
        </button>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Signed-in dashboard: shows session info, lets the user enable/disable 2FA
// ---------------------------------------------------------------------------
function Dashboard({ user, onLoggedOut, refreshUser }) {
  const [step, setStep] = useState("idle"); // idle | settingUp | confirming
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const startSetup = async () => {
    setError("");
    try {
      const data = await api("/2fa/setup", { method: "POST" });
      setQrCode(data.qrCode);
      setSecret(data.secret);
      setStep("confirming");
    } catch (err) {
      setError(err.message);
    }
  };

  const confirmSetup = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api("/2fa/confirm", { method: "POST", body: { token } });
      setSuccess("Two-factor authentication enabled.");
      setStep("idle");
      setToken("");
      refreshUser();
    } catch (err) {
      setError(err.message);
    }
  };

  const disable2FA = async () => {
    setError("");
    try {
      await api("/2fa/disable", { method: "POST" });
      setSuccess("Two-factor authentication disabled.");
      refreshUser();
    } catch (err) {
      setError(err.message);
    }
  };

  const logout = async () => {
    try {
      await api("/logout", { method: "POST" });
    } finally {
      onLoggedOut();
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={20} className="text-emerald-600" />
          <h1 className="text-lg font-semibold text-slate-900">Signed in</h1>
        </div>
        <button onClick={logout} className="text-slate-500 hover:text-slate-800" aria-label="Log out">
          <LogOut size={18} />
        </button>
      </div>

      <p className="text-sm text-slate-600 mb-4">
        Signed in as <span className="font-medium text-slate-900">{user.email}</span>
      </p>

      <Banner>{error}</Banner>
      <Banner tone="success">{success}</Banner>

      <div className="border-t border-slate-200 pt-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-700">Two-factor authentication</span>
          <span
            className={`text-xs font-medium px-2 py-1 rounded-full ${
              user.twoFactorEnabled
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {user.twoFactorEnabled ? "Enabled" : "Disabled"}
          </span>
        </div>

        {step === "idle" && (
          <button
            onClick={user.twoFactorEnabled ? disable2FA : startSetup}
            className="w-full border border-slate-300 rounded-md py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {user.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}
          </button>
        )}

        {step === "confirming" && (
          <div className="mt-2">
            <div className="flex items-center gap-2 mb-2 text-sm text-slate-600">
              <QrCode size={16} />
              Scan with your authenticator app
            </div>
            {qrCode && (
              <img src={qrCode} alt="2FA setup QR code" className="mx-auto mb-2 border border-slate-200 rounded-md" />
            )}
            <p className="text-xs text-slate-400 text-center mb-3 break-all">
              Or enter this key manually: <span className="font-mono">{secret}</span>
            </p>
            <form onSubmit={confirmSetup} className="space-y-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-center text-lg tracking-[0.5em] outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="000000"
                value={token}
                onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
              />
              <button
                type="submit"
                disabled={token.length !== 6}
                className="w-full bg-slate-900 text-white text-sm font-medium rounded-md py-2 hover:bg-slate-800 disabled:opacity-50"
              >
                Confirm and enable
              </button>
            </form>
          </div>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Root component - decides which screen to show
// ---------------------------------------------------------------------------
export default function LoginApp() {
  const [view, setView] = useState("loading"); // loading | login | register | 2fa | dashboard
  const [user, setUser] = useState(null);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api("/me");
      setUser(data);
      setView("dashboard");
    } catch {
      setUser(null);
      setView("login");
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  return (
    <div className="min-h-[480px] w-full flex items-center justify-center bg-slate-50 p-6">
      {view === "loading" && <p className="text-sm text-slate-400">Loading...</p>}

      {view === "login" && (
        <LoginForm
          onLoggedIn={refreshUser}
          onNeeds2FA={() => setView("2fa")}
          onSwitchToRegister={() => setView("register")}
        />
      )}

      {view === "register" && (
        <RegisterForm
          onRegistered={() => setView("login")}
          onSwitchToLogin={() => setView("login")}
        />
      )}

      {view === "2fa" && (
        <TwoFactorForm onVerified={refreshUser} onCancel={() => setView("login")} />
      )}

      {view === "dashboard" && user && (
        <Dashboard user={user} onLoggedOut={() => setView("login")} refreshUser={refreshUser} />
      )}
    </div>
  );
}
