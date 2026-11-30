function canonical(value: unknown): string {

  if (Array.isArray(value)) {
    return "[" +
      value.map(canonical).join(",") +
      "]";
  }

  if (value !== null &&
      typeof value === "object") {

    const object =
      value as Record<string, unknown>;

    return "{" +
      Object.keys(object)
        .sort()
        .map(key =>
          JSON.stringify(key) + ":" +
          canonical(object[key])
        )
        .join(",") +
      "}";
  }

  return JSON.stringify(value) ?? "null";
}

export async function fingerprintEvidence(
  data: unknown
): Promise<string> {

  const bytes = new TextEncoder().encode(
    canonical(data)
  );

  const digest = await crypto.subtle.digest(
    "SHA-256", bytes
  );

  return Array.from(new Uint8Array(digest))
    .map(byte =>
      byte.toString(16).padStart(2, "0")
    )
    .join("");
}
