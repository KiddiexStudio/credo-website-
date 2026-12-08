import axios from 'axios';

export const API_BASE = process.env.REACT_APP_API_URL || '';

function getOrCreateSessionId() {
  let sid = localStorage.getItem('credo_session_id');
  if (!sid) {
    sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('credo_session_id', sid);
  }
  return sid;
}

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  config.headers['x-session-id'] = getOrCreateSessionId();
  const token = localStorage.getItem('credo_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function assetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/assets/')) {
    return url;
  }
  return `${API_BASE}${url}`;
}

export function formatINR(amount, currency = 'INR') {
  const num = Number(amount || 0);
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(num);
  }
  return `${currency} ${num.toFixed(2)}`;
}

export default api;
