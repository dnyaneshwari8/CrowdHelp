/**
 * Global Error Handler Middleware
 * Standardizes all error responses across the API without leaking sensitive internals.
 */
const errorMiddleware = (err, req, res, next) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Something went wrong on our end.';

    // Mongoose bad ObjectId
    if (err.name === 'CastError') {
        statusCode = 400;
        message = `Invalid ${err.path || 'identifier'}.`;
    }

    // Mongoose duplicate key (supports Mongoose 9 keyValue and legacy errmsg)
    if (err.code === 11000) {
        statusCode = 400;
        if (err.keyValue && typeof err.keyValue === 'object') {
            const fields = Object.keys(err.keyValue).join(', ');
            message = `Duplicate value for ${fields}. Please use a different value.`;
        } else {
            const match = typeof err.errmsg === 'string' ? err.errmsg.match(/(["'])(\\?.)*?\1/) : null;
            message = match
                ? `Duplicate field value: ${match[0]}. Please use another value.`
                : 'A record with this value already exists.';
        }
    }

    // Mongoose validation error
    if (err.name === 'ValidationError' && err.errors) {
        statusCode = 400;
        const errors = Object.values(err.errors).map((el) => el.message);
        message = `Invalid input data. ${errors.join('. ')}`;
    }

    // Malformed JSON body
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        statusCode = 400;
        message = 'Invalid JSON payload.';
    }

    // Multer errors
    if (err.name === 'MulterError') {
        statusCode = 400;
        if (err.code === 'LIMIT_FILE_SIZE') {
            message = 'File is too large. Maximum allowed size is 5MB.';
        } else {
            message = err.message || 'File upload error.';
        }
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        message = 'Invalid token. Please log in again.';
    }
    if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Your token has expired. Please log in again.';
    }

    const status = statusCode >= 400 && statusCode < 500 ? 'fail' : 'error';

    // Development exposes stack trace only when NODE_ENV is explicitly 'development'
    if (process.env.NODE_ENV === 'development') {
        return res.status(statusCode).json({
            success: false,
            status,
            message,
            stack: err.stack
        });
    }

    // Production: never leak internal 500 error details or stack traces
    if (statusCode >= 500) {
        console.error('[Unhandled Server Error]', err);
        message = 'Internal server error. Please try again later.';
    }

    res.status(statusCode).json({
        success: false,
        status,
        message
    });
};

module.exports = errorMiddleware;
