const crypto = require('crypto');
const jwt = require('jsonwebtoken');

let cachedDevSecret = null;

/**
 * Returns the JWT signing/verification secret.
 * In production, JWT_SECRET is strictly required (never falls back to a hardcoded string).
 * In development/test, if unset, an ephemeral random secret is generated per process so
 * signing and verification always agree without exposing a predictable fallback.
 */
const getJwtSecret = () => {
    const envSecret = process.env.JWT_SECRET;
    if (envSecret && envSecret.trim().length > 0) {
        if (process.env.NODE_ENV === 'production' && envSecret.trim().length < 32) {
            throw new Error('FATAL: JWT_SECRET must be at least 32 characters long in production.');
        }
        return envSecret.trim();
    }

    if (process.env.NODE_ENV === 'production') {
        throw new Error('FATAL: JWT_SECRET environment variable is required in production.');
    }

    if (!cachedDevSecret) {
        cachedDevSecret = crypto.randomBytes(48).toString('hex');
        console.warn('[SECURITY WARNING] JWT_SECRET is not set. Using an ephemeral random secret for this development session. Set JWT_SECRET in backend/.env to persist sessions across restarts.');
    }
    return cachedDevSecret;
};

const signToken = (id) => {
    return jwt.sign({ id }, getJwtSecret(), {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    });
};

const verifyToken = (token) => {
    return jwt.verify(token, getJwtSecret());
};

const getCookieOptions = () => {
    const isProduction = process.env.NODE_ENV === 'production';
    const maxAgeDays = parseInt(process.env.JWT_COOKIE_EXPIRES_IN_DAYS || '7', 10);
    const sameSite = process.env.COOKIE_SAMESITE || (isProduction ? 'none' : 'lax');

    return {
        httpOnly: true,
        secure: isProduction || sameSite === 'none',
        sameSite,
        path: '/',
        maxAge: maxAgeDays * 24 * 60 * 60 * 1000
    };
};

const setAuthCookie = (res, token) => {
    res.cookie('jwt', token, getCookieOptions());
};

const clearAuthCookie = (res) => {
    const options = getCookieOptions();
    res.clearCookie('jwt', {
        httpOnly: options.httpOnly,
        secure: options.secure,
        sameSite: options.sameSite,
        path: options.path
    });
};

/**
 * Extracts JWT from HTTP-only cookie first, falling back to Authorization Bearer header
 * for API clients and automated tests.
 */
const extractToken = (req) => {
    if (req.cookies && req.cookies.jwt && req.cookies.jwt !== 'loggedout') {
        return req.cookies.jwt;
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const bearerToken = authHeader.slice(7).trim();
        if (bearerToken && bearerToken !== 'null' && bearerToken !== 'undefined') {
            return bearerToken;
        }
    }

    return null;
};

/**
 * SHA-256 hash helper for OTPs and password reset tokens.
 */
const hashToken = (value) => {
    return crypto.createHash('sha256').update(String(value)).digest('hex');
};

/**
 * Constant-time string comparison to mitigate timing attacks.
 */
const safeEqual = (a, b) => {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
};

module.exports = {
    getJwtSecret,
    signToken,
    verifyToken,
    setAuthCookie,
    clearAuthCookie,
    extractToken,
    hashToken,
    safeEqual
};
