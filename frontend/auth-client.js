const TOKEN_KEY = 'auth_token';
const LOGIN_PAGE = 'login.html';

export function storeToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    console.error('Failed to store token:', error);
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (error) {
    console.error('Failed to retrieve token:', error);
    return null;
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    console.error('Failed to clear token:', error);
  }
}

function parseToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    
    const payloadB64 = parts[1];
    const base64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const paddedBase64 = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=');
    const payload = JSON.parse(atob(paddedBase64));
    return payload;
  } catch (error) {
    return null;
  }
}

function isTokenExpired(token) {
  const payload = parseToken(token);
  if (!payload || !payload.exp) return true;
  return Date.now() > payload.exp * 1000;
}

export function isAuthenticated() {
  const token = getToken();
  if (!token) return false;
  
  if (isTokenExpired(token)) {
    clearToken();
    return false;
  }
  
  return true;
}

export function attachAuthHeader(headers = {}) {
  const token = getToken();
  if (token && !isTokenExpired(token)) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export function logout() {
  clearToken();
  window.location.href = LOGIN_PAGE;
}

export function checkAuthAndRedirect(requireAuth = true) {
  if (requireAuth && !isAuthenticated()) {
    const currentPath = window.location.pathname + window.location.search;
    sessionStorage.setItem('redirectAfterLogin', currentPath);
    window.location.href = LOGIN_PAGE;
  }
}

export function handleAuthError(response) {
  if (response.status === 401) {
    clearToken();
    const currentPath = window.location.pathname + window.location.search;
    sessionStorage.setItem('redirectAfterLogin', currentPath);
    window.location.href = LOGIN_PAGE;
  }
  return response;
}

export function getUserId() {
  const token = getToken();
  if (!token || isTokenExpired(token)) return null;
  const payload = parseToken(token);
  return payload?.userId || null;
}

export function getUserEmail() {
  const token = getToken();
  if (!token || isTokenExpired(token)) return null;
  const payload = parseToken(token);
  return payload?.email || null;
}