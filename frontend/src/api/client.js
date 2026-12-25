const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'campusdrive_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

const parseResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return response.json();
  return response.text();
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const token = getToken();
  const options = {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  };

  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${path}`, options);
  const data = await parseResponse(response);

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.details = data?.details;
    throw error;
  }

  return data;
}

export async function downloadFile(tenantId, fileId, fileName) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/tenants/${tenantId}/files/${fileId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    let message = 'Download failed';
    try {
      const data = await response.json();
      message = data.error || message;
    } catch { /* binary or empty body */ }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function previewFile(tenantId, fileId) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/tenants/${tenantId}/files/${fileId}/preview`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    let message = 'Preview failed';
    try {
      const data = await response.json();
      message = data.error || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }

  return URL.createObjectURL(await response.blob());
}

export { API_BASE };
