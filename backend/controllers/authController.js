const crypto = require('crypto');
const User = require('../models/User');
const {
    signToken,
    setAuthCookie,
    clearAuthCookie,
    hashToken,
    safeEqual
} = require('../config/jwt');
const { sendConfirmationEmail } = require('../utils/emailSender');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s\-()]{7,15}$/;
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const RESET_TOKEN_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;

const generateOTP = () => crypto.randomInt(100000, 1000000).toString();

const sanitizeUser = (user) => {
    const obj = user.toObject ? user.toObject() : { ...user };
    delete obj.password;
    delete obj.otp;
    delete obj.otpExpires;
    delete obj.otpAttempts;
    delete obj.resetTokenHash;
    delete obj.resetTokenExpires;
    delete obj.passwordChangedAt;
    return obj;
};

/**
 * Register a new donor user
 */
exports.register = async (req, res) => {
    try {
        const { name, email, phone, password, confirmPassword } = req.body || {};

        if (!name || !email || !phone || !password || !confirmPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide all required fields (name, email, phone, password, confirmPassword).'
            });
        }

        const cleanName = String(name).trim();
        const cleanEmail = String(email).toLowerCase().trim();
        const cleanPhone = String(phone).trim();

        if (cleanName.length < 2 || cleanName.length > 100) {
            return res.status(400).json({
                status: 'fail',
                message: 'Name must be between 2 and 100 characters long.'
            });
        }

        if (!EMAIL_REGEX.test(cleanEmail)) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid email address.'
            });
        }

        if (!PHONE_REGEX.test(cleanPhone)) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid phone number.'
            });
        }

        if (typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({
                status: 'fail',
                message: 'Password must be at least 6 characters long.'
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'Passwords do not match.'
            });
        }

        const existingUser = await User.findOne({
            $or: [{ email: cleanEmail }, { phone: cleanPhone }]
        });
        if (existingUser) {
            return res.status(400).json({
                status: 'fail',
                message: 'An account already exists with this email or phone number.'
            });
        }

        const newUser = await User.create({
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            password,
            role: 'USER',
            isVerified: true
        });

        // Welcome email (best-effort; does not fail registration)
        sendConfirmationEmail(
            { donorEmail: cleanEmail, donorName: cleanName },
            null,
            `Welcome to CrowdHelp, ${cleanName}! Your account has been created successfully.`,
            'Welcome to CrowdHelp!'
        ).catch((emailErr) => {
            console.warn('[Registration Email Note] Email notification skipped:', emailErr.message);
        });

        const token = signToken(newUser._id);
        setAuthCookie(res, token);

        res.status(201).json({
            status: 'success',
            message: 'Registration successful! Your account is active.',
            token,
            data: { user: sanitizeUser(newUser) }
        });
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map((val) => val.message);
            return res.status(400).json({ status: 'fail', message: messages.join(', ') });
        }
        if (error.code === 11000) {
            const field = error.keyValue ? Object.keys(error.keyValue)[0] : 'field';
            return res.status(400).json({
                status: 'fail',
                message: `An account already exists with this ${field}.`
            });
        }
        console.error('Registration Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to complete registration. Please try again.'
        });
    }
};

/**
 * Login user
 */
exports.login = async (req, res) => {
    try {
        const { identifier, email, phone, password } = req.body || {};
        const loginId = identifier || email || phone;

        if (!loginId || !password || typeof password !== 'string') {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide email/phone and password.'
            });
        }

        const cleanIdentifier = String(loginId).trim();
        if (!cleanIdentifier) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide email/phone and password.'
            });
        }

        const user = await User.findOne({
            $or: [{ email: cleanIdentifier.toLowerCase() }, { phone: cleanIdentifier }]
        }).select('+password');

        if (!user || !(await user.comparePassword(password, user.password))) {
            return res.status(401).json({
                status: 'fail',
                message: 'Incorrect email/phone or password.'
            });
        }

        if (user.isBlocked) {
            return res.status(403).json({
                status: 'fail',
                message: 'Your account is blocked by an administrator.'
            });
        }

        if (!user.isVerified) {
            return res.status(403).json({
                status: 'fail',
                message: 'Your account is not verified yet. Please verify your email OTP.'
            });
        }

        const token = signToken(user._id);
        setAuthCookie(res, token);

        res.status(200).json({
            status: 'success',
            token,
            data: { user: sanitizeUser(user) }
        });
    } catch (error) {
        console.error('Login Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to log in right now. Please try again.'
        });
    }
};

/**
 * Logout user (clears HTTP-only auth cookie)
 */
exports.logout = (req, res) => {
    clearAuthCookie(res);
    res.status(200).json({
        status: 'success',
        message: 'Logged out successfully.'
    });
};

/**
 * Get current authenticated user session
 */
exports.getMe = (req, res) => {
    res.status(200).json({
        status: 'success',
        data: { user: sanitizeUser(req.user) }
    });
};

/**
 * Request password reset OTP.
 * Never returns the OTP in the HTTP response and avoids user enumeration.
 */
exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body || {};

        if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid email address.'
            });
        }

        const cleanEmail = email.toLowerCase().trim();
        const user = await User.findOne({ email: cleanEmail }).select('+otp +otpExpires +otpAttempts');

        const genericResponse = {
            status: 'success',
            message: 'If an account exists for that email, a 6-digit OTP has been sent. It will expire in 10 minutes.'
        };

        if (!user) {
            return res.status(200).json(genericResponse);
        }

        const otp = generateOTP();
        user.otp = hashToken(otp);
        user.otpExpires = new Date(Date.now() + OTP_EXPIRY_MS);
        user.otpAttempts = 0;
        user.resetTokenHash = undefined;
        user.resetTokenExpires = undefined;
        await user.save({ validateBeforeSave: false });

        await sendConfirmationEmail(
            { donorEmail: cleanEmail, donorName: user.name },
            null,
            `Your OTP for resetting your CrowdHelp password is ${otp}. It is valid for 10 minutes. Do not share this code with anyone.`,
            'Password Reset OTP - CrowdHelp'
        );

        res.status(200).json(genericResponse);
    } catch (error) {
        console.error('[Forgot Password] Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to process password reset request. Please try again.'
        });
    }
};

/**
 * Verify OTP for account activation or password reset.
 * Enforces expiration, SHA-256 hashed comparison, and max attempt limits.
 * Never accepts any hardcoded bypass OTP.
 */
exports.verifyOTP = async (req, res) => {
    try {
        const { email, otp, type } = req.body || {};

        if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid email address.'
            });
        }

        if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid 6-digit OTP.'
            });
        }

        const cleanEmail = email.toLowerCase().trim();
        const cleanOtp = String(otp).trim();

        const user = await User.findOne({ email: cleanEmail }).select('+otp +otpExpires +otpAttempts');
        if (!user || !user.otp || !user.otpExpires) {
            return res.status(400).json({
                status: 'fail',
                message: 'Invalid or expired OTP. Please request a new one.'
            });
        }

        if (user.otpExpires.getTime() < Date.now()) {
            user.otp = undefined;
            user.otpExpires = undefined;
            user.otpAttempts = 0;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({
                status: 'fail',
                message: 'OTP has expired. Please request a new one.'
            });
        }

        if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
            user.otp = undefined;
            user.otpExpires = undefined;
            user.otpAttempts = 0;
            await user.save({ validateBeforeSave: false });
            return res.status(429).json({
                status: 'fail',
                message: 'Too many invalid OTP attempts. Please request a new OTP.'
            });
        }

        const hashedInput = hashToken(cleanOtp);
        if (!safeEqual(hashedInput, user.otp)) {
            user.otpAttempts = (user.otpAttempts || 0) + 1;
            if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
                user.otp = undefined;
                user.otpExpires = undefined;
                user.otpAttempts = 0;
                await user.save({ validateBeforeSave: false });
                return res.status(429).json({
                    status: 'fail',
                    message: 'Maximum OTP attempts exceeded. Please request a new OTP.'
                });
            }
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({
                status: 'fail',
                message: `Invalid OTP. ${MAX_OTP_ATTEMPTS - user.otpAttempts} attempt(s) remaining.`
            });
        }

        // OTP is valid: clear OTP state immediately to prevent reuse
        user.otp = undefined;
        user.otpExpires = undefined;
        user.otpAttempts = 0;

        if (type === 'password_reset') {
            const resetToken = crypto.randomBytes(32).toString('hex');
            user.resetTokenHash = hashToken(resetToken);
            user.resetTokenExpires = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);
            await user.save({ validateBeforeSave: false });

            return res.status(200).json({
                status: 'success',
                message: 'OTP verified. You may now reset your password.',
                resetToken
            });
        }

        // Registration verification flow
        user.isVerified = true;
        await user.save({ validateBeforeSave: false });

        const token = signToken(user._id);
        setAuthCookie(res, token);

        res.status(200).json({
            status: 'success',
            token,
            data: { user: sanitizeUser(user) }
        });
    } catch (error) {
        console.error('Verify OTP Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to verify OTP. Please try again.'
        });
    }
};

/**
 * Reset Password using single-use resetToken issued by verifyOTP
 */
exports.resetPassword = async (req, res) => {
    try {
        const { email, resetToken, password, confirmPassword } = req.body || {};

        if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid email address.'
            });
        }

        if (!resetToken || typeof resetToken !== 'string') {
            return res.status(400).json({
                status: 'fail',
                message: 'Password reset token is required. Please verify your OTP first.'
            });
        }

        if (!password || typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({
                status: 'fail',
                message: 'New password must be at least 6 characters long.'
            });
        }

        if (confirmPassword !== undefined && password !== confirmPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'Passwords do not match.'
            });
        }

        const cleanEmail = email.toLowerCase().trim();
        const user = await User.findOne({ email: cleanEmail }).select('+resetTokenHash +resetTokenExpires');

        if (!user || !user.resetTokenHash || !user.resetTokenExpires) {
            return res.status(400).json({
                status: 'fail',
                message: 'Invalid or expired reset session. Please restart the forgot password flow.'
            });
        }

        if (user.resetTokenExpires.getTime() < Date.now()) {
            user.resetTokenHash = undefined;
            user.resetTokenExpires = undefined;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({
                status: 'fail',
                message: 'Password reset session has expired. Please request a new OTP.'
            });
        }

        if (!safeEqual(hashToken(resetToken.trim()), user.resetTokenHash)) {
            return res.status(400).json({
                status: 'fail',
                message: 'Invalid reset token. Please request a new OTP.'
            });
        }

        user.password = password;
        user.resetTokenHash = undefined;
        user.resetTokenExpires = undefined;
        user.otp = undefined;
        user.otpExpires = undefined;
        user.otpAttempts = 0;
        await user.save();

        clearAuthCookie(res);

        res.status(200).json({
            status: 'success',
            message: 'Password reset successful. Please log in with your new password.'
        });
    } catch (error) {
        console.error('Reset Password Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to reset password. Please try again.'
        });
    }
};

/**
 * Change Password for authenticated user
 */
exports.changePassword = async (req, res) => {
    try {
        const { oldPassword, newPassword, confirmPassword } = req.body || {};

        if (!oldPassword || !newPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide both your current password and new password.'
            });
        }

        if (typeof newPassword !== 'string' || newPassword.length < 6) {
            return res.status(400).json({
                status: 'fail',
                message: 'New password must be at least 6 characters long.'
            });
        }

        if (confirmPassword !== undefined && newPassword !== confirmPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'New passwords do not match.'
            });
        }

        if (oldPassword === newPassword) {
            return res.status(400).json({
                status: 'fail',
                message: 'New password must be different from your current password.'
            });
        }

        const user = await User.findById(req.user.id).select('+password');
        if (!user || !(await user.comparePassword(oldPassword, user.password))) {
            return res.status(401).json({
                status: 'fail',
                message: 'Incorrect current password.'
            });
        }

        user.password = newPassword;
        await user.save();

        const token = signToken(user._id);
        setAuthCookie(res, token);

        res.status(200).json({
            status: 'success',
            token,
            message: 'Password changed successfully.'
        });
    } catch (error) {
        console.error('Change Password Error:', error.message);
        res.status(500).json({
            status: 'error',
            message: 'Unable to change password. Please try again.'
        });
    }
};
