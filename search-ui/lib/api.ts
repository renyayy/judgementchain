const API_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL || "http://localhost:4000/api";

export function buildApiUrl(
  path: string,
  query?: Record<string, string | number | undefined>,
) {
  const base =
    API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(cleanPath, base);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      url.searchParams.set(key, String(value));
    }
  }

  // #region agent log
  fetch("http://127.0.0.1:7629/ingest/70cce494-8696-47ea-bccc-803503af8c0b", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "c68d3f",
    },
    body: JSON.stringify({
      sessionId: "c68d3f",
      runId: "pre-fix",
      hypothesisId: "H1-H2-H3",
      location: "search-ui/lib/api.ts:buildApiUrl",
      message: "buildApiUrl resolved URL",
      data: {
        inputPath: path,
        apiBaseUrl: API_BASE_URL,
        finalUrl: url.toString(),
        hasQuery: !!query,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion agent log

  return url.toString();
}

export async function getJson<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
  const finalUrl = buildApiUrl(path, query);

  // #region agent log
  fetch("http://127.0.0.1:7629/ingest/70cce494-8696-47ea-bccc-803503af8c0b", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "c68d3f",
    },
    body: JSON.stringify({
      sessionId: "c68d3f",
      runId: "pre-fix",
      hypothesisId: "H1-H2-H3",
      location: "search-ui/lib/api.ts:getJson",
      message: "getJson fetch",
      data: {
        path,
        finalUrl,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion agent log

  const res = await fetch(finalUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Request failed with status ${res.status}`);
  }

  return (await res.json()) as T;
}

export async function postJson<T, B = unknown>(
  path: string,
  body: B,
): Promise<T> {
  const finalUrl = buildApiUrl(path);

  // #region agent log
  fetch("http://127.0.0.1:7629/ingest/70cce494-8696-47ea-bccc-803503af8c0b", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "c68d3f",
    },
    body: JSON.stringify({
      sessionId: "c68d3f",
      runId: "pre-fix",
      hypothesisId: "H1-H2-H3",
      location: "search-ui/lib/api.ts:postJson",
      message: "postJson fetch",
      data: {
        path,
        finalUrl,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion agent log

  const res = await fetch(finalUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  const contentType = res.headers.get("content-type");
  const isJson = contentType && contentType.includes("application/json");

  if (!res.ok) {
    if (isJson) {
      const data = await res.json().catch(() => undefined);
      const message =
        (data && (data.error?.message ?? data.message)) ||
        `Request failed with status ${res.status}`;
      throw new Error(message);
    }
    const text = await res.text().catch(() => "");
    throw new Error(text || `Request failed with status ${res.status}`);
  }

  if (!isJson) {
    // @ts-expect-error - caller expects JSON, but backend did not return it
    return undefined;
  }

  return (await res.json()) as T;
}

