import crypto from 'crypto';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const JWT_EXPIRATION_DAYS = 7;
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;

function base64UrlEncode(buffer) {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function signJwt(payload, secret) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const headerB64 = base64UrlEncode(Buffer.from(JSON.stringify(header)));
  const payloadB64 = base64UrlEncode(Buffer.from(JSON.stringify(payload)));
  const data = `${headerB64}.${payloadB64}`;
  const signature = base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());
  return `${data}.${signature}`;
}

function verifyJwt(token, secret) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  
  const [headerB64, payloadB64, signature] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const expectedSignature = base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());
  
  if (signature !== expectedSignature) return null;
  
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64'));
    if (payload.exp && Date.now() > payload.exp * 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password) {
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  
  const salt = crypto.randomBytes(SALT_LENGTH);
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEY_LENGTH, { N: 16384 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt.toString('hex')}:${derivedKey.toString('hex')}`);
    });
  });
}

export async function comparePassword(password, hash) {
  if (!password || !hash) return false;
  
  const parts = hash.split(':');
  if (parts.length !== 2) return false;
  
  const [saltHex, keyHex] = parts;
  const salt = Buffer.from(saltHex, 'hex');
  
  return new Promise((resolve) => {
    crypto.scrypt(password, salt, KEY_LENGTH, { N: 16384 }, (err, derivedKey) => {
      if (err) resolve(false);
      else resolve(derivedKey.toString('hex') === keyHex);
    });
  });
}

export function generateToken(userId, email) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    userId,
    email,
    iat: now,
    exp: now + (JWT_EXPIRATION_DAYS * 24 * 60 * 60)
  };
  return signJwt(payload, JWT_SECRET);
}

export function verifyToken(token) {
  return verifyJwt(token, JWT_SECRET);
}

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  
  if (!token) {
    return res.status(401).json({ success: false, error: 'Access token required' });
  }
  
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(403).json({ success: false, error: 'Invalid or expired token' });
  }
  
  req.user = { userId: decoded.userId, email: decoded.email };
  next();
}

export function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = { userId: decoded.userId, email: decoded.email };
    }
  }
  next();
}

export function getUserIdFromToken(authHeader) {
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return null;
  
  const decoded = verifyToken(token);
  return decoded ? decoded.userId : null;
}