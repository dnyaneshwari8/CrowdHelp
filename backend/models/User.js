const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide your name'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'Please provide your email'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address']
    },
    phone: {
        type: String,
        required: [true, 'Please provide your phone number'],
        unique: true,
        trim: true
    },
    password: {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: 6,
        select: false // Don't return password by default
    },
    role: {
        type: String,
        enum: ['USER', 'NGO', 'ADMIN'],
        default: 'USER'
    },
    // NGO Specific Fields
    organizationName: { type: String, trim: true },
    organizationDescription: { type: String },
    organizationEmail: { type: String, lowercase: true, trim: true },
    organizationPhone: { type: String, trim: true },
    registrationNumber: { type: String, trim: true },
    website: { type: String, trim: true },
    organizationLogo: { type: String, default: '' },
    ngoStatus: {
        type: String,
        enum: ['PENDING', 'APPROVED', 'REJECTED', 'NONE'],
        default: 'NONE'
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    otp: {
        type: String,
        select: false
    },
    otpExpires: {
        type: Date,
        select: false
    },
    otpAttempts: {
        type: Number,
        default: 0,
        select: false
    },
    resetTokenHash: {
        type: String,
        select: false
    },
    resetTokenExpires: {
        type: Date,
        select: false
    },
    passwordChangedAt: {
        type: Date,
        select: false
    },
    isBlocked: {
        type: Boolean,
        default: false
    },
    profileImage: {
        type: String,
        default: ''
    },
    favorites: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Campaign'
    }],
    certificates: [{
        type: String // Store certificate IDs or paths
    }]
}, { timestamps: true });

// Optimize frequent dashboard and search queries
userSchema.index({ role: 1 });
userSchema.index({ ngoStatus: 1 });
userSchema.index({ isVerified: 1 });

// Hash password before saving and track password change time
userSchema.pre('save', async function() {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 12);
    if (!this.isNew) {
        this.passwordChangedAt = new Date(Date.now() - 1000);
    }
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword, userPassword) {
    return await bcrypt.compare(candidatePassword, userPassword);
};

// Check whether user changed password after the JWT was issued
userSchema.methods.changedPasswordAfter = function(jwtTimestamp) {
    if (this.passwordChangedAt && jwtTimestamp) {
        const changedTimestamp = Math.floor(this.passwordChangedAt.getTime() / 1000);
        return jwtTimestamp < changedTimestamp;
    }
    return false;
};

module.exports = mongoose.model('User', userSchema);
