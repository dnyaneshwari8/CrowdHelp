const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const ngoApplicationController = require('./ngoApplicationController');
const { isValidObjectId } = require('../utils/sanitize');
const { resolveUploadedFileUrl, cleanupRequestFiles } = require('../utils/multerConfig');

/**
 * Get current user profile with real donation stats and leaderboard rank
 */
exports.getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate('favorites', 'title image category goalAmount currentAmount description endDate status createdBy')
            .select('-password -otp -otpExpires -otpAttempts -resetTokenHash -resetTokenExpires -passwordChangedAt');

        if (!user) {
            return res.status(404).json({ status: 'fail', message: 'User not found.' });
        }

        const stats = await Donation.aggregate([
            { $match: { userId: user._id, status: 'completed' } },
            {
                $group: {
                    _id: null,
                    totalDonated: { $sum: '$amount' },
                    count: { $sum: 1 }
                }
            }
        ]);

        // Calculate actual donor rank from completed donations
        let rank = null;
        if (stats.length > 0 && stats[0].totalDonated > 0) {
            const higherDonors = await Donation.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: '$userId', total: { $sum: '$amount' } } },
                { $match: { total: { $gt: stats[0].totalDonated } } },
                { $count: 'count' }
            ]);
            rank = (higherDonors[0]?.count || 0) + 1;
        }

        res.status(200).json({
            status: 'success',
            data: {
                user,
                stats: stats.length > 0
                    ? { totalDonated: stats[0].totalDonated, count: stats[0].count, rank }
                    : { totalDonated: 0, count: 0, rank: null }
            }
        });
    } catch (error) {
        console.error('getProfile Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load profile.' });
    }
};

/**
 * Update user profile (explicit allowlist)
 */
exports.updateProfile = async (req, res) => {
    try {
        const { name, phone } = req.body || {};
        const updateData = {};

        if (name !== undefined) {
            const cleanName = String(name).trim();
            if (cleanName.length < 2 || cleanName.length > 100) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Name must be between 2 and 100 characters.' });
            }
            updateData.name = cleanName;
        }

        if (phone !== undefined) {
            const cleanPhone = String(phone).trim();
            if (!/^[+]?[\d\s\-()]{7,15}$/.test(cleanPhone)) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Please provide a valid phone number.' });
            }
            updateData.phone = cleanPhone;
        }

        if (req.file) {
            updateData.profileImage = await resolveUploadedFileUrl(req.file, 'crowdhelp_avatars');
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({ status: 'fail', message: 'No valid fields provided to update.' });
        }

        const user = await User.findByIdAndUpdate(req.user._id, updateData, {
            new: true,
            runValidators: true
        }).select('-password -otp -otpExpires -otpAttempts -resetTokenHash -resetTokenExpires -passwordChangedAt');

        res.status(200).json({ status: 'success', data: { user } });
    } catch (error) {
        cleanupRequestFiles(req);
        if (error.code === 11000) {
            return res.status(400).json({ status: 'fail', message: 'That phone number is already in use.' });
        }
        console.error('updateProfile Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update profile.' });
    }
};

/**
 * Add/Remove campaign from favorites
 */
exports.toggleFavorite = async (req, res) => {
    try {
        const { campaignId } = req.body || {};
        if (!isValidObjectId(campaignId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const campaignExists = await Campaign.exists({ _id: campaignId });
        if (!campaignExists) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        const user = await User.findById(req.user._id);
        const isFavorite = user.favorites.some((id) => String(id) === campaignId);

        if (isFavorite) {
            user.favorites.pull(campaignId);
        } else {
            user.favorites.addToSet(campaignId);
        }

        await user.save({ validateBeforeSave: false });

        res.status(200).json({
            status: 'success',
            message: isFavorite ? 'Removed from favorites' : 'Added to favorites',
            isFavorite: !isFavorite
        });
    } catch (error) {
        console.error('toggleFavorite Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update favorites.' });
    }
};

/**
 * Legacy endpoint delegates directly to canonical NGOApplication workflow
 */
exports.applyNGO = ngoApplicationController.submitApplication;

/**
 * Get user certificates (excluding payment secrets/signatures)
 */
exports.getCertificates = async (req, res) => {
    try {
        const donations = await Donation.find({
            userId: req.user._id,
            status: 'completed'
        })
            .select('_id campaignId amount createdAt certificateUrl receiptUrl razorpay_order_id')
            .populate('campaignId', 'title')
            .sort('-createdAt');

        res.status(200).json({ status: 'success', data: { certificates: donations } });
    } catch (error) {
        console.error('getCertificates Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load certificates.' });
    }
};
