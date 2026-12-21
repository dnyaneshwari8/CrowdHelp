const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const NGOApplication = require('../models/NGOApplication');
const { sanitizeUrl } = require('../utils/sanitize');
const { resolveUploadedFileUrl, cleanupRequestFiles } = require('../utils/multerConfig');

/**
 * Masks anonymous donor identity before sending donation records to NGO views
 */
const maskDonationForNGO = (donation) => {
    const obj = donation.toObject ? donation.toObject() : { ...donation };
    delete obj.razorpay_signature;
    if (obj.isAnonymous) {
        obj.donorName = 'Anonymous Donor';
        obj.donorEmail = 'Hidden (Anonymous)';
        obj.userId = null;
    }
    return obj;
};

/**
 * Get NGO dashboard stats
 */
exports.getDashboardStats = async (req, res) => {
    try {
        const ngoId = req.user._id;

        const totalCampaigns = await Campaign.countDocuments({ createdBy: ngoId });
        const activeCampaigns = await Campaign.countDocuments({ createdBy: ngoId, status: 'APPROVED' });

        const now = new Date();
        const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        const [currentMonthStats, lastMonthStats, donationStats, campaignPerformance, rawRecentDonations, trend] =
            await Promise.all([
                Donation.aggregate([
                    { $match: { ngoId, status: 'completed', createdAt: { $gte: startOfCurrentMonth } } },
                    { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } }
                ]),
                Donation.aggregate([
                    { $match: { ngoId, status: 'completed', createdAt: { $gte: startOfLastMonth, $lt: startOfCurrentMonth } } },
                    { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } }
                ]),
                Donation.aggregate([
                    { $match: { ngoId, status: 'completed' } },
                    {
                        $group: {
                            _id: null,
                            totalAmount: { $sum: '$amount' },
                            count: { $sum: 1 },
                            uniqueDonors: { $addToSet: '$userId' }
                        }
                    }
                ]),
                Campaign.find({ createdBy: ngoId })
                    .select('title currentAmount goalAmount status image endDate')
                    .sort('-currentAmount')
                    .limit(5),
                Donation.find({ ngoId, status: 'completed' })
                    .select('-razorpay_signature')
                    .sort('-createdAt')
                    .limit(5)
                    .populate('userId', 'name email')
                    .populate('campaignId', 'title'),
                Donation.aggregate([
                    {
                        $match: {
                            ngoId,
                            status: 'completed',
                            createdAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) }
                        }
                    },
                    {
                        $group: {
                            _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
                            amount: { $sum: '$amount' }
                        }
                    },
                    { $sort: { '_id.year': 1, '_id.month': 1 } }
                ])
            ]);

        const currentMonthAmount = currentMonthStats.length > 0 ? currentMonthStats[0].amount : 0;
        const lastMonthAmount = lastMonthStats.length > 0 ? lastMonthStats[0].amount : 0;

        let growth = 0;
        if (lastMonthAmount > 0) {
            growth = ((currentMonthAmount - lastMonthAmount) / lastMonthAmount) * 100;
        } else if (currentMonthAmount > 0) {
            growth = 100;
        }

        res.status(200).json({
            status: 'success',
            data: {
                organizationName: req.user.organizationName || req.user.name,
                totalCampaigns,
                activeCampaigns,
                totalDonations: donationStats.length > 0 ? donationStats[0].count : 0,
                uniqueDonors: donationStats.length > 0 ? donationStats[0].uniqueDonors.length : 0,
                totalAmountRaised: donationStats.length > 0 ? donationStats[0].totalAmount : 0,
                monthlyGrowth: Number(growth.toFixed(1)),
                currentMonthDonations: currentMonthStats.length > 0 ? currentMonthStats[0].count : 0,
                campaignPerformance,
                recentDonations: rawRecentDonations.map(maskDonationForNGO),
                trend
            }
        });
    } catch (error) {
        console.error('getDashboardStats Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO dashboard stats.' });
    }
};

/**
 * Get NGO campaign analytics
 */
exports.getNGOAnalytics = async (req, res) => {
    try {
        const ngoId = req.user._id;
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const [monthlyTrend, categoryDist, performance] = await Promise.all([
            Donation.aggregate([
                { $match: { ngoId, status: 'completed', createdAt: { $gte: sixMonthsAgo } } },
                {
                    $group: {
                        _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
                        amount: { $sum: '$amount' }
                    }
                },
                { $sort: { '_id.year': 1, '_id.month': 1 } }
            ]),
            Campaign.aggregate([
                { $match: { createdBy: ngoId } },
                { $group: { _id: '$category', count: { $sum: 1 } } }
            ]),
            Campaign.find({ createdBy: ngoId })
                .sort('-currentAmount')
                .limit(5)
                .select('title currentAmount goalAmount')
        ]);

        res.status(200).json({
            status: 'success',
            data: {
                monthlyTrend: monthlyTrend || [],
                categoryDist: categoryDist || [],
                performance: performance || []
            }
        });
    } catch (error) {
        console.error('getNGOAnalytics Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO analytics.' });
    }
};

/**
 * Update NGO profile details (explicit allowlist)
 */
exports.updateNGOProfile = async (req, res) => {
    try {
        const { organizationName, organizationDescription, organizationPhone, website } = req.body || {};
        const updateData = {};

        if (organizationName !== undefined && String(organizationName).trim()) {
            updateData.organizationName = String(organizationName).trim();
        }
        if (organizationDescription !== undefined) {
            updateData.organizationDescription = String(organizationDescription).trim();
        }
        if (organizationPhone !== undefined) {
            updateData.organizationPhone = String(organizationPhone).trim();
        }
        if (website !== undefined) {
            updateData.website = sanitizeUrl(website);
        }
        if (req.file) {
            updateData.organizationLogo = await resolveUploadedFileUrl(req.file, 'crowdhelp_ngo_logos');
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
        console.error('updateNGOProfile Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update NGO profile.' });
    }
};

/**
 * Get donations received for NGO campaigns (anonymous donor privacy preserved)
 */
exports.getDonationsReceived = async (req, res) => {
    try {
        const donations = await Donation.find({ ngoId: req.user._id, status: 'completed' })
            .select('-razorpay_signature')
            .sort('-createdAt')
            .populate('campaignId', 'title')
            .populate('userId', 'name email');

        res.status(200).json({
            status: 'success',
            data: { donations: donations.map(maskDonationForNGO) }
        });
    } catch (error) {
        console.error('getDonationsReceived Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO donations.' });
    }
};

/**
 * Get NGO's own campaigns
 */
exports.getMyCampaigns = async (req, res) => {
    try {
        const campaigns = await Campaign.find({ createdBy: req.user._id }).sort('-createdAt');
        res.status(200).json({ status: 'success', data: { campaigns } });
    } catch (error) {
        console.error('getMyCampaigns Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO campaigns.' });
    }
};

/**
 * Get NGO documents (Applications and uploaded files)
 */
exports.getNGODocuments = async (req, res) => {
    try {
        const applications = await NGOApplication.find({ userId: req.user._id }).sort('-createdAt');
        res.status(200).json({
            status: 'success',
            data: { applications }
        });
    } catch (error) {
        console.error('getNGODocuments Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO documents.' });
    }
};
