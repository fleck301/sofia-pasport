// Only same-origin API calls need a JSON response from the demo tunnel.
export function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (location.hostname.endsWith(".ngrok-free.dev")) {
    headers.set("ngrok-skip-browser-warning", "1");
  }
  return fetch(path, { ...options, headers });
}
