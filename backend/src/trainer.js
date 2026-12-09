import { config } from "./config.js";

export function trainerFetch(path, { method = "GET", body, timeout = 30000 } = {}) {
  return fetch(config.trainerUrl + path, {
    method,
    headers: { "content-type": "application/json", "x-api-key": config.trainerSecret },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
}
