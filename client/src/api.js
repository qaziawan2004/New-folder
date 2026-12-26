export const BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5170" : ""))
  .replace(/\/+$/, "");

export async function api(path, options = {}) {
  if (!BASE && !import.meta.env.DEV) {
    throw new Error("API is not configured. Deploy the server, set VITE_API_URL to its URL in Vercel, then redeploy the frontend.");
  }
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Could not connect to the API at ${BASE}. Check the API deployment and its CORS settings.`,
        { cause: error },
      );
    }
    throw error;
  }
  const isJson = res.headers.get("content-type")?.includes("application/json");
  if (!isJson) {
    throw new Error(
      `The API at ${BASE} returned a webpage instead of JSON. Set VITE_API_URL to the deployed API origin in Vercel, then redeploy the frontend.`,
    );
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status}).`);
  return data;
}

export const json = (method, body, token) => ({
  method,
  headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body),
});
