/**
 * Base API client abstraction for tomorrow's backend integration.
 * Set VITE_API_BASE_URL in .env when the live backend is ready.
 */

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || '',
  isMockMode: !import.meta.env.VITE_API_BASE_URL,
};

export function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(`dd_cg_${key}`);
    return raw === null ? fallback : JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key, value) {
  try {
    localStorage.setItem(`dd_cg_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocal(key) {
  try {
    localStorage.removeItem(`dd_cg_${key}`);
  } catch {
    // Ignore
  }
}

export function delay(ms = 350) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function requestJson(path, options = {}) {
  if (!API_CONFIG.baseUrl) {
    throw new Error('Backend URL not configured (running in local mock mode).');
  }
  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(detail || `Request failed with status ${response.status}`);
  }
  return response.json();
}
