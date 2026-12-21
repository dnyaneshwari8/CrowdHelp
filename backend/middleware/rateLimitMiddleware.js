const { rateLimit } = require('express-rate-limit');

const buildLimiter = ({ windowMs, max, message }) =>
    rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            status: 'fail',
            message
        }
    });

const isProd = process.env.NODE_ENV === 'production';

exports.apiLimiter = buildLimiter({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 300 : 1000,
    message: 'Too many requests from this IP. Please try again after 15 minutes.'
});

exports.authLimiter = buildLimiter({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 20 : 100,
    message: 'Too many authentication attempts. Please try again after 15 minutes.'
});

exports.otpLimiter = buildLimiter({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 10 : 50,
    message: 'Too many OTP or password reset attempts. Please try again after 15 minutes.'
});

exports.supportLimiter = buildLimiter({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 10 : 50,
    message: 'Too many support messages submitted. Please wait before submitting again.'
});
