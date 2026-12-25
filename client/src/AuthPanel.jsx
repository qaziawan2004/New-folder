import { useState } from "react";
import { api, json } from "./api";

export default function AuthPanel({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = {
      email: form.get("email"),
      password: form.get("password"),
    };
    setBusy(true);
    setError("");
    try {
      const path = mode === "register" ? "/auth/register" : "/auth/login";
      onAuthenticated(await api(path, json("POST", credentials)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-panel" aria-label="User account">
      <div>
        <p className="panel-kicker">Community account</p>
        <h2>{mode === "register" ? "Create your account" : "Sign in to report"}</h2>
        <p className="auth-description">Reports and the map are public. Sign in to submit reports and rate resolved issues.</p>
      </div>
      <div className="auth-switch" aria-label="Account action">
        <button type="button" className={mode === "login" ? "active" : ""} aria-pressed={mode === "login"}
          onClick={() => { setMode("login"); setError(""); }}>Sign in</button>
        <button type="button" className={mode === "register" ? "active" : ""} aria-pressed={mode === "register"}
          onClick={() => { setMode("register"); setError(""); }}>Create account</button>
      </div>
      <form className="user-auth-form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" maxLength="254" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            minLength={mode === "register" ? 10 : undefined} maxLength="128" required />
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="submit-btn" type="submit" disabled={busy}>
          {busy ? "Please wait..." : mode === "register" ? "Create account" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
