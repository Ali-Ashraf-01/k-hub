export const API_BASE_URL = String(
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5187"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, { status, payload, retryAfter } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
    this.retryAfter = retryAfter;
  }
}

export function resolveBackendUrl(path) {
  if (!path) {
    return "";
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiRequest(
  path,
  {
    token,
    method = "GET",
    body,
    headers: suppliedHeaders,
    signal,
  } = {}
) {
  if (!path.startsWith("/") || path.startsWith("/api/api/")) {
    throw new Error(`Invalid API path: ${path}`);
  }

  const headers = new Headers(suppliedHeaders);
  if (token) {
    headers.set("Authorization", `Bearer ${token.replace(/^Bearer\s+/i, "")}`);
  }

  const isFormData = body instanceof FormData;
  let requestBody;

  if (body !== undefined) {
    if (isFormData) {
      requestBody = body;
    } else if (typeof body === "string") {
      requestBody = body;
    } else {
      headers.set("Content-Type", "application/json");
      requestBody = JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(resolveBackendUrl(path), {
      method,
      headers,
      body: requestBody,
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError("تعذر الاتصال بخادم K-HUB.", { payload: error });
  }

  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = responseText;
    }
  }

  if (response.status === 401 && token) {
    window.dispatchEvent(new CustomEvent("khub:unauthorized"));
  }

  if (!response.ok) {
    const retryAfter =
      response.headers.get("Retry-After") ??
      payload?.retryAfterSeconds?.toString();
    const responseMessage =
      payload?.error ??
      payload?.detail ??
      payload?.title ??
      `HTTP ${response.status}`;
    const message = response.status === 429 && retryAfter
      ? `${responseMessage} Retry after ${retryAfter} seconds.`
      : responseMessage;
    throw new ApiError(message, {
      status: response.status,
      payload,
      retryAfter,
    });
  }

  return payload;
}
