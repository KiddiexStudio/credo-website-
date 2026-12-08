const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

const JWT_SECRET = process.env.JWT_SECRET || 'credo-dev-secret-change-in-production';

function extractToken(req) {
  if (req.cookies && req.cookies.credo_token) {
    return req.cookies.credo_token;
  }
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7);
  }
  return null;
}

async function loadUserFromToken(token) {
  const decoded = jwt.verify(token, JWT_SECRET);
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: { role: true },
  });
  if (!user || !user.isActive) return null;
  return user;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const user = await loadUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

async function optionalAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      const user = await loadUserFromToken(token);
      if (user) req.user = user;
    }
  } catch (err) {
    // Ignore invalid optional token
  }
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role.name)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

function signAuthToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role.name },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = process.env.COOKIE_SECURE === 'true' || isProd;
  res.cookie('credo_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie('credo_token', { path: '/' });
}

module.exports = {
  requireAuth,
  optionalAuth,
  requireRole,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
};
