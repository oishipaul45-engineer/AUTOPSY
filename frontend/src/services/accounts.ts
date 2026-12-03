const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

const AUTOPSY_SESSION_STORAGE = "autopsy-account-session-v1";

let sessionToken = "";
let accountId: string | null = null;
let expiryTimer: number | undefined;

function clearSession(expired = false) {
  try {
    sessionStorage.removeItem(AUTOPSY_SESSION_STORAGE);
  } catch { /* Storage unavailable. */ }

  sessionToken = "";
  accountId = null;
  if (expiryTimer !== undefined) window.clearTimeout(expiryTimer);
  expiryTimer = undefined;
  window.dispatchEvent(new CustomEvent("autopsy-account", {detail: null}));
  if (expired) window.dispatchEvent(new CustomEvent("autopsy-session-expired"));
}

function setSession(token: string, expiresAt: number) {
  sessionToken = token;
  try {
    sessionStorage.setItem(
      AUTOPSY_SESSION_STORAGE,
      JSON.stringify({ token, expiresAt })
    );
  } catch { /* Storage unavailable. */ }

  if (expiryTimer !== undefined) window.clearTimeout(expiryTimer);
  expiryTimer = window.setTimeout(() => clearSession(true), Math.max(0, expiresAt * 1000 - Date.now()));
}

export async function verifyAccountSession() {
  if (!sessionToken) return;
  try { await getAccount(); } catch { /* Network errors do not invalidate a session. */ }
}

class AccountError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export function currentAccountId() { return accountId; }

export function accountToken() {
  return sessionToken;
}

export interface AccountProfile {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    created_at: string;
  };
  usage: {
    used: number;
    limit: number;
    remaining: number;
  };
}

async function request(
  path: string,
  method = "GET",
  body?: object
) {
  const headers = new Headers({
    "Content-Type": "application/json"
  });

  const requestToken = sessionToken;
  if (requestToken)
    headers.set("Authorization", `Bearer ${requestToken}`);

  const response = await fetch(
    `${API}/api/accounts/${path}`,
    {
      method,
      credentials: "include",
      headers,
      redirect: "error",
      body: body ? JSON.stringify(body) : undefined
    }
  );

  const data = await response.json();

  if (!response.ok && path === "me" && response.status === 401 && requestToken && sessionToken === requestToken) clearSession(true);
  if (!response.ok)
    throw new AccountError(
      typeof data.detail === "string" ? data.detail : "Account request failed.", response.status
    );

  return data;
}

export async function authenticate(
  mode: "signup" | "login",
  name: string,
  email: string,
  password: string
): Promise<AccountProfile> {

  const result = await request(
    mode,
    "POST",
    mode === "signup"
      ? {name, email, password}
      : {email, password}
  );

  setSession(result.access_token, result.expires_at);
  const profile = await getAccount();
  window.dispatchEvent(new CustomEvent("autopsy-account", {detail: profile}));
  window.dispatchEvent(new Event("autopsy-login-success"));
  return profile;
}

export async function getAccount(): Promise<AccountProfile> {
  const token = sessionToken;
  const profile: AccountProfile = await request("me");
  if (token && token === sessionToken) accountId = profile.user.id;
  return profile;
}

export async function logoutAccount() {
  const token = sessionToken;
  try { await request("logout", "POST"); }
  finally { if (sessionToken === token) clearSession(); }
}

export async function startGithubLogin() {
  // The verifier must be stored on the exact origin receiving the callback.
  const response = await fetch(`${API}/api/accounts/github/config`, {redirect: "error"});
  if (!response.ok) throw new Error("GitHub sign-in is unavailable. Please try again.");
  const config = await response.json() as {frontend_url: string};
  const frontend = new URL(config.frontend_url);
  if (!["http:", "https:"].includes(frontend.protocol)) throw new Error("GitHub sign-in is not configured correctly.");
  if (window.location.origin !== frontend.origin) {
    frontend.search = "github_start=1";
    frontend.hash = "";
    window.location.assign(frontend.toString());
    return;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const binding = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem("autopsy-github-verifier", verifier);
  window.location.assign(`${API}/api/accounts/github/start?binding=${binding}`);
}

export async function exchangeGithubTicket(ticket: string): Promise<AccountProfile> {
  const verifier = sessionStorage.getItem("autopsy-github-verifier") || "";
  sessionStorage.removeItem("autopsy-github-verifier");
  if (!verifier) throw new Error("Sign-in could not be verified in this browser tab. Please try again.");
  const result = await request("github/exchange", "POST", {ticket, verifier});
  setSession(result.access_token, result.expires_at);
  const profile = await getAccount();
  window.dispatchEvent(new CustomEvent("autopsy-account", {detail: profile}));
  window.dispatchEvent(new Event("autopsy-login-success"));
  return profile;
}


async function restoreStoredSession() {
  try {
    const raw = sessionStorage.getItem(AUTOPSY_SESSION_STORAGE);
    if (!raw) return;

    const saved = JSON.parse(raw);

    if (
      typeof saved.token !== "string" ||
      !saved.token ||
      !Number.isFinite(saved.expiresAt) ||
      saved.expiresAt * 1000 <= Date.now()
    ) {
      clearSession(true);
      return;
    }

    setSession(saved.token, saved.expiresAt);

    const restoringToken = saved.token;

    try {
      const profile = await getAccount();

      if (sessionToken !== restoringToken) return;

      window.dispatchEvent(
        new CustomEvent("autopsy-account", { detail: profile })
      );
    } catch (error) {
      if (
        sessionToken === restoringToken &&
        error instanceof AccountError &&
        error.status === 401
      ) {
        clearSession(true);
      }
    }

  } catch {
    sessionStorage.removeItem(AUTOPSY_SESSION_STORAGE);
  }
}

if (typeof window !== "undefined") {
  void restoreStoredSession();
}
