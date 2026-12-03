import { accountToken, getAccount, verifyAccountSession } from "./accounts";
const API = (
  (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""))
).replace(/\/+$/, "");

let accessKey = "";

export interface AccessStatus {
  access_required: boolean;
  authorized: boolean;
  mode: "researcher" | "public";
}

export function hasResearchAccess() { return Boolean(accessKey); }

export function clearResearchAccess() {
  accessKey = "";
}

export async function apiFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {

  const url = new URL(
    input,
    window.location.href
  );

  const apiOrigin = new URL(
    API,
    window.location.href
  ).origin;

  const headers = new Headers(init.headers);

  if (
    accessKey &&
    url.origin === apiOrigin &&
    url.pathname.startsWith("/api/")
  ) {

    headers.set(
      "X-Autopsy-Access-Key",
      accessKey
    );
  }

  const token = accountToken();
  if (token && url.origin === apiOrigin && url.pathname.startsWith("/api/")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(input, { ...init, headers, redirect: "error" });
  if (url.origin === apiOrigin && url.pathname.startsWith("/api/") && token !== accountToken()) throw new Error("Your session changed. Please retry.");
  if (token && response.status === 401) void verifyAccountSession();
  if (token && init.method?.toUpperCase() === "POST" && url.origin === apiOrigin && url.pathname.startsWith("/api/")) {
    void getAccount().then(profile => {
      if (accountToken() === token) window.dispatchEvent(new CustomEvent("autopsy-account", {detail: profile}));
    }).catch(() => {});
  }
  return response;
}

export async function getAccessStatus():
  Promise<AccessStatus> {

  const response = await apiFetch(
    `${API}/api/access/status`
  );

  if (!response.ok)
    throw new Error(
      "Access service unavailable."
    );

  return response.json();
}

export async function unlockResearchAccess(
  key: string
): Promise<AccessStatus> {

  const response = await fetch(
    `${API}/api/access/status`,
    {
      headers: {
        "X-Autopsy-Access-Key": key.trim()
      },
      redirect: "error"
    }
  );

  if (!response.ok)
    throw new Error(
      "Access service unavailable."
    );

  const status: AccessStatus =
    await response.json();

  if (!status.authorized)
    throw new Error(
      "Invalid researcher access key."
    );

  accessKey = key.trim();

  return status;
}
