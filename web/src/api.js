const TOKEN_KEY = "feal_token";

export function apiBase() {
  return (import.meta.env.VITE_API_URL || "http://127.0.0.1:8788").replace(/\/$/, "");
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(`${apiBase()}${path}`, { ...options, headers });
  const data = await response.json().catch((error) => {
    if (options.signal?.aborted) throw error;
    return {};
  });
  if (!response.ok) throw new Error(data.error || "Ошибка запроса");
  return data;
}

export function mediaUrl(id) {
  return `${apiBase()}/api/media/${id}`;
}
