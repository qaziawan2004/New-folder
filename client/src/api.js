export const BASE = import.meta.env.VITE_API_URL || "http://localhost:5170";

export async function api(path, options = {}) {
  const res = await fetch(`${BASE}/api${path}`, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}

export const json = (method, body, token) => ({
  method,
  headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body),
});
