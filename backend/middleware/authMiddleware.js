const User = require('../models/User');
const { extractToken, verifyToken } = require('../config/jwt');

/**
 * Middleware to protect routes and check for valid JWT (cookie or Bearer token)
 */
exports.protect = async (req, res, next) => {
    try {
        const token = extractToken(req);

        if (!token) {
            return res.status(401).json({
                status: 'fail',
                message: 'You are not logged in. Please log in to get access.'
            });
        }

        // Verify token using shared secret helper
        const decoded = verifyToken(token);

        if (!decoded || !decoded.id) {
            return res.status(401).json({
                status: 'fail',
                message: 'Invalid token payload. Please log in again.'
            });
        }

        // Check if user still exists
        const currentUser = await User.findById(decoded.id).select('+passwordChangedAt');
        if (!currentUser) {
            return res.status(401).json({
                status: 'fail',
                message: 'The user belonging to this token no longer exists. Please log in again.'
            });
        }

        // Check if user is blocked
        if (currentUser.isBlocked) {
            return res.status(403).json({
                status: 'fail',
                message: 'Your account is blocked. Please contact support.'
            });
        }

        // Check if password was changed after token issuance
        if (currentUser.changedPasswordAfter(decoded.iat)) {
            return res.status(401).json({
                status: 'fail',
                message: 'Your password was recently changed. Please log in again.'
            });
        }

        // Never leave sensitive fields attached to req.user
        currentUser.passwordChangedAt = undefined;
        req.user = currentUser;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                status: 'fail',
                message: 'Invalid token. Please log in again.'
            });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                status: 'fail',
                message: 'Your token has expired. Please log in again.'
            });
        }
        if (error.name === 'CastError') {
            return res.status(401).json({
                status: 'fail',
                message: 'Invalid authentication token. Please log in again.'
            });
        }

        console.error('Auth Middleware Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Authentication service error. Please try again.'
        });
    }
};

/**
 * Optional authentication: attaches req.user when a valid token is present,
 * but allows unauthenticated requests to proceed.
 */
exports.optionalProtect = async (req, res, next) => {
    try {
        const token = extractToken(req);
        if (!token) return next();

        const decoded = verifyToken(token);
        if (!decoded || !decoded.id) return next();

        const currentUser = await User.findById(decoded.id).select('+passwordChangedAt');
        if (
            currentUser &&
            !currentUser.isBlocked &&
            !currentUser.changedPasswordAfter(decoded.iat)
        ) {
            currentUser.passwordChangedAt = undefined;
            req.user = currentUser;
        }
    } catch {
        // Ignore invalid/expired tokens on optional routes
    }
    next();
};

/**
 * Middleware to restrict access based on user roles
 */
const restrictTo = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                status: 'fail',
                message: 'Authentication required.'
            });
        }
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                status: 'fail',
                message: 'You do not have permission to perform this action.'
            });
        }
        next();
    };
};

/**
 * Require the user to be an NGO with APPROVED status
 */
exports.requireApprovedNGO = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            status: 'fail',
            message: 'Authentication required.'
        });
    }
    if (req.user.role !== 'NGO' || req.user.ngoStatus !== 'APPROVED') {
        return res.status(403).json({
            status: 'fail',
            message: 'Access denied. Only approved NGOs can perform this action.'
        });
    }
    next();
};

exports.restrictTo = restrictTo;
exports.allowUser = () => restrictTo('USER');
exports.allowNGO = () => restrictTo('NGO');
exports.allowAdmin = () => restrictTo('ADMIN');
