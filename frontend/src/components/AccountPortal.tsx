import { useEffect, useState } from "react";
import { Fingerprint, ArrowUpRight, LogOut, GitBranch } from "lucide-react";

import {
  authenticate,
  startGithubLogin,
  accountToken,
  getAccount,
  logoutAccount
} from "../services/accounts";

import type {
  AccountProfile
} from "../services/accounts";

import "./AccountPortal.css";

export default function AccountPortal({authError = ""}: {authError?: string}) {

  const [mode, setMode] = useState<"signup" | "login">(
      () => sessionStorage.getItem("autopsy-auth-mode") === "login"
        ? "login"
        : "signup"
    );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (authError) setError(authError); }, [authError]);

  useEffect(() => {

    let active = true;
    const onAccount = (event: Event) => setProfile((event as CustomEvent<AccountProfile | null>).detail);
    const onExpired = () => { setProfile(null); setMode("login"); setError("Your session expired. Please sign in again."); };
    const onError = (event: Event) => setError((event as CustomEvent<string>).detail);
    window.addEventListener("autopsy-account", onAccount);
    window.addEventListener("autopsy-session-expired", onExpired);
    window.addEventListener("autopsy-auth-error", onError);

    if (accountToken()) {
      getAccount()
        .then(data => {
          if (active) setProfile(data);
        })
        .catch(() => {
          if (active) setError("Session unavailable. Sign in again.");
        });
    }

    return () => { active = false; window.removeEventListener("autopsy-account", onAccount); window.removeEventListener("autopsy-session-expired", onExpired); window.removeEventListener("autopsy-auth-error", onError); };

  }, []);

  async function submit() {

    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const result = await authenticate(
        mode, name.trim(), email.trim(), password
      );

      setProfile(result);
      setPassword("");

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message
          : "Authentication failed."
      );

    } finally {
      setBusy(false);
    }
  }

  async function githubLogin() {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await startGithubLogin(); }
    catch { setError("Unable to start GitHub sign-in. Please check your connection and try again."); }
    finally { setBusy(false); }
  }

  async function logout() {

    setBusy(true);

    try {
      await logoutAccount();
      setProfile(null);
      setPassword("");
      setError("");
      setMode("login");

    } catch {
      setProfile(null);
      setError("Signed out locally. Server logout could not be confirmed.");

    } finally {
      setBusy(false);
    }
  }

  return (

    <section className="account-portal">

      <div className="account-identity">

        <img src="/autopsy-monogram.svg" alt="AUTOPSY" />

        <small>RESEARCH IDENTITY / 008</small>

        <h2>
          Your research.<br />
          Your identity<span>.</span>
        </h2>

        <p>
          A personal workspace for language forensics,
          experimental evidence and scientific discovery.
        </p>

        <Fingerprint size={85} strokeWidth={.5} />

        <small>PRIVATE ACCOUNT / SECURE SESSION</small>

      </div>

      <div className="account-form-panel">

        {profile ? (

          <>

            <small>AUTHENTICATED RESEARCHER</small>

            <h2>Welcome, {profile.user.name}.</h2>

            <p>{profile.user.email}</p>

            <div className="account-profile-grid">

              <div>
                <small>ACCOUNT ROLE</small>
                <strong>{profile.user.role}</strong>
              </div>

              <div>
                <small>DAILY EXPERIMENT LIMIT</small>
                <strong>{profile.usage.limit}</strong>
              </div>

              <div>
                <small>RECORDED USAGE</small>
                <strong>{profile.usage.used}</strong>
              </div>

              <div>
                <small>REMAINING QUOTA</small>
                <strong>{profile.usage.remaining}</strong>
              </div>

            </div>

            <p>
              Your cloud experiment allowance resets at 00:00 UTC.
              Your investigation history is private to your account.
            </p>

            <button
              className="account-submit"
              disabled={busy}
              onClick={() => void logout()}
            >
              SIGN OUT <LogOut size={15} />
            </button>

          </>

        ) : (

          <>

            <small>AUTOPSY / ACCOUNT ACCESS</small>

            <h2>
              {mode === "signup"
                ? "Create your identity."
                : "Welcome back."}
            </h2>

            <div className="account-tabs">

              <button
                className={mode === "signup" ? "active" : ""}
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
              >
                Create account
              </button>

              <button
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Sign in
              </button>

            </div>

            <button type="button" className="account-submit github-signin" disabled={busy} onClick={() => void githubLogin()}>
              <GitBranch size={18} aria-hidden="true" />
              <span>{busy ? "Connecting..." : "Continue with GitHub"}</span>
            </button>

            <form onSubmit={event => {
              event.preventDefault();
              void submit();
            }}>

              {mode === "signup" && (
                <>
                  <label htmlFor="account-name">FULL NAME</label>
                  <input
                    id="account-name"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </>
              )}

              <label htmlFor="account-email">EMAIL ADDRESS</label>

              <input
                id="account-email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="researcher@example.com"
              />

              <label htmlFor="account-password">PASSWORD</label>

              <input
                id="account-password"
                type="password"
                required
                minLength={mode === "signup" ? 10 : 1}
                maxLength={128}
                autoComplete={
                  mode === "signup"
                    ? "new-password"
                    : "current-password"
                }
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={
                  mode === "signup"
                    ? "At least 10 characters"
                    : "Your password"
                }
              />

              <button
                type="submit"
                className="account-submit"
                disabled={busy}
              >
                {busy
                  ? "AUTHENTICATING..."
                  : mode === "signup"
                    ? "CREATE ACCOUNT"
                    : "ENTER WORKSPACE"}

                <ArrowUpRight size={16} />
              </button>

            </form>

          </>
        )}

        {error && (
          <p className="account-error" role="alert">
            {error}
          </p>
        )}

        <small>
          Passwords are hashed. Session credentials
          are retained only in browser memory.
        </small>

      </div>

    </section>
  );
}

