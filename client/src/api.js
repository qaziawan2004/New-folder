export const BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5170" : ""))
  .replace(/\/+$/, "");

export async function api(path, options = {}) {
  if (!BASE && !import.meta.env.DEV) {
    throw new Error("API is not configured. Set VITE_API_URL to the deployed server URL.");
  }
  const res = await fetch(`${BASE}/api${path}`, options);
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : {};
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status}).`);
  return data;
}

export const json = (method, body, token) => ({
  method,
  headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body),
});
