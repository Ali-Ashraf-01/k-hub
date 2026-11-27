import { apiRequest } from "./api.js";

const ACCESS_TOKEN_KEY = "accessToken";

function request(path, options) {
  return apiRequest(path, {
    token: localStorage.getItem(ACCESS_TOKEN_KEY),
    ...options,
  });
}

export function apiGet(path, options = {}) {
  return request(path, { method: "GET", ...options });
}

export function apiPost(path, body, options = {}) {
  return request(path, { method: "POST", body, ...options });
}

export function apiPut(path, body, options = {}) {
  return request(path, { method: "PUT", body, ...options });
}

export function apiPatch(path, body, options = {}) {
  return request(path, { method: "PATCH", body, ...options });
}

export function apiDelete(path, body, options = {}) {
  return request(path, { method: "DELETE", body, ...options });
}
