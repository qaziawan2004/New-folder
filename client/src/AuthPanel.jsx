import { useState } from "react";
import { api, json } from "./api";

export default function AuthPanel({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [challengeId, setChallengeId] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function switchMode(nextMode) {
    setMode(nextMode);
    setChallengeId("");
    setError("");
    setNotice("");
  }

  async function submitCredentials(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const emailValue = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (mode === "register") {
        const result = await api("/auth/register", json("POST", {
          name: form.get("name"),
          fatherName: form.get("fatherName"),
          email: emailValue,
          password,
        }));
        setEmail(emailValue);
        setMode("login");
        setNotice(result.message);
        return;
      }

      const result = await api("/auth/login", json("POST", { email: emailValue, password }));
      setEmail(emailValue);
      setChallengeId(result.challengeId);
      setNotice("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      onAuthenticated(await api("/auth/verify-otp", json("POST", {
        challengeId,
        otp: form.get("otp"),
      })));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const awaitingOtp = Boolean(challengeId);

  return (
    <section className="auth-panel" aria-label="User account">
      <div>
        <p className="panel-kicker">Community account</p>
        <h2>{awaitingOtp ? "Verify your email" : mode === "register" ? "Create your account" : "Sign in to report"}</h2>
        <p className="auth-description">
          {awaitingOtp
            ? `Enter the six-digit code sent to ${email}.`
            : "Reports and the map are public. Sign in to submit reports and rate resolved issues."}
        </p>
      </div>

      {awaitingOtp ? (
        <>
          <form className="user-auth-form" onSubmit={submitOtp}>
            <label className="field">
              <span>Email verification code</span>
              <input name="otp" type="text" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" maxLength="6" minLength="6" aria-label="Six-digit email verification code" required />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="submit-btn" type="submit" disabled={busy}>
              {busy ? "Verifying..." : "Verify and sign in"}
            </button>
          </form>
          <button type="button" className="auth-back" onClick={() => switchMode("login")}>
            Back to sign in
          </button>
        </>
      ) : (
        <>
          <div className="auth-switch" aria-label="Account action">
            <button type="button" className={mode === "login" ? "active" : ""} aria-pressed={mode === "login"}
              onClick={() => switchMode("login")}>Sign in</button>
            <button type="button" className={mode === "register" ? "active" : ""} aria-pressed={mode === "register"}
              onClick={() => switchMode("register")}>Create account</button>
          </div>
          <form className="user-auth-form" onSubmit={submitCredentials}>
            {mode === "register" && (
              <>
                <label className="field">
                  <span>Your name</span>
                  <input name="name" type="text" autoComplete="given-name" maxLength="80" required />
                </label>
                <label className="field">
                  <span>Father&apos;s name</span>
                  <input name="fatherName" type="text" autoComplete="off" maxLength="80" required />
                </label>
              </>
            )}
            <label className="field">
              <span>Email</span>
              <input name="email" type="email" autoComplete="email" maxLength="254" value={email}
                onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label className="field">
              <span>Password</span>
              <input name="password" type="password"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                minLength={mode === "register" ? 10 : undefined} maxLength="128" required />
            </label>
            {notice && <p className="auth-notice" role="status">{notice}</p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="submit-btn" type="submit" disabled={busy}>
              {busy ? "Please wait..." : mode === "register" ? "Create account" : "Continue"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
