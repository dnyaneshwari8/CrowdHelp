const User = require('../models/User');
const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');
const NGOApplication = require('../models/NGOApplication');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { Parser } = require('json2csv');
const { sendConfirmationEmail } = require('../utils/emailSender');
const { escapeRegex, isValidObjectId, escapeCsvCell } = require('../utils/sanitize');

/**
 * NGO Application Management
 */
exports.getNGOApplications = async (req, res) => {
    try {
        const applications = await NGOApplication.find()
            .sort('-createdAt')
            .populate('userId', 'name email');
        res.status(200).json({ status: 'success', data: { applications } });
    } catch (error) {
        console.error('getNGOApplications Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load NGO applications.' });
    }
};

exports.approveNGO = async (req, res) => {
    try {
        const { applicationId, adminRemarks } = req.body || {};
        if (!isValidObjectId(applicationId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid application ID.' });
        }

        const application = await NGOApplication.findById(applicationId);
        if (!application) {
            return res.status(404).json({ status: 'fail', message: 'Application not found.' });
        }
        if (application.status === 'APPROVED') {
            return res.status(400).json({ status: 'fail', message: 'Application is already approved.' });
        }

        const user = await User.findById(application.userId);
        if (!user) {
            return res.status(404).json({ status: 'fail', message: 'Applicant user account no longer exists.' });
        }

        application.status = 'APPROVED';
        application.adminRemarks = typeof adminRemarks === 'string' ? adminRemarks.trim() : '';
        await application.save();

        user.role = 'NGO';
        user.ngoStatus = 'APPROVED';
        user.organizationName = application.organizationName;
        user.organizationDescription = application.description;
        user.organizationEmail = application.email;
        user.organizationPhone = application.phone;
        user.registrationNumber = application.registrationNumber;
        user.website = application.website;
        if (application.logo) user.organizationLogo = application.logo;
        await user.save({ validateBeforeSave: false });

        await AuditLog.create({
            action: 'ADMIN_APPROVED_NGO',
            performedBy: req.user._id,
            targetId: user._id,
            targetModel: 'User',
            details: `Approved NGO: ${application.organizationName}`
        });

        await Notification.create({
            recipient: user._id,
            title: 'NGO Application Approved',
            message: `Congratulations! Your NGO application for "${application.organizationName}" has been approved.`,
            type: 'APPLICATION_STATUS',
            relatedId: application._id,
            relatedModel: 'NGOApplication'
        });

        sendConfirmationEmail(
            { donorEmail: user.email, donorName: user.name },
            null,
            `Congratulations! Your NGO application for "${application.organizationName}" has been approved. You can now access the NGO dashboard and start creating campaigns.`,
            'NGO Application Approved - CrowdHelp'
        ).catch(() => {});

        res.status(200).json({ status: 'success', message: 'NGO approved successfully.' });
    } catch (error) {
        console.error('approveNGO Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to approve NGO application.' });
    }
};

exports.rejectNGO = async (req, res) => {
    try {
        const { applicationId, adminRemarks } = req.body || {};
        if (!isValidObjectId(applicationId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid application ID.' });
        }

        const cleanRemarks = typeof adminRemarks === 'string' ? adminRemarks.trim() : '';
        if (!cleanRemarks) {
            return res.status(400).json({ status: 'fail', message: 'Please provide remarks for rejection.' });
        }

        const application = await NGOApplication.findById(applicationId);
        if (!application) {
            return res.status(404).json({ status: 'fail', message: 'Application not found.' });
        }
        if (application.status === 'REJECTED') {
            return res.status(400).json({ status: 'fail', message: 'Application is already rejected.' });
        }

        application.status = 'REJECTED';
        application.adminRemarks = cleanRemarks;
        await application.save();

        const user = await User.findById(application.userId);
        if (user) {
            user.ngoStatus = 'REJECTED';
            await user.save({ validateBeforeSave: false });

            await Notification.create({
                recipient: user._id,
                title: 'NGO Application Rejected',
                message: `Your NGO application for "${application.organizationName}" has been rejected. Reason: ${cleanRemarks}`,
                type: 'APPLICATION_STATUS',
                relatedId: application._id,
                relatedModel: 'NGOApplication'
            });

            sendConfirmationEmail(
                { donorEmail: user.email, donorName: user.name },
                null,
                `We regret to inform you that your NGO application for "${application.organizationName}" has been rejected.\n\nReason: ${cleanRemarks}`,
                'NGO Application Update - CrowdHelp'
            ).catch(() => {});
        }

        await AuditLog.create({
            action: 'ADMIN_REJECTED_NGO',
            performedBy: req.user._id,
            targetId: application._id,
            targetModel: 'NGOApplication',
            details: `Rejected NGO application: ${application.organizationName}. Reason: ${cleanRemarks}`
        });

        res.status(200).json({ status: 'success', message: 'NGO rejected successfully.' });
    } catch (error) {
        console.error('rejectNGO Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to reject NGO application.' });
    }
};

/**
 * Campaign Approval Workflow
 */
exports.getPendingCampaigns = async (req, res) => {
    try {
        const campaigns = await Campaign.find({ status: 'PENDING' })
            .sort('-createdAt')
            .populate('createdBy', 'name organizationName')
            .populate('ngoId', 'organizationName');
        res.status(200).json({ status: 'success', data: { campaigns } });
    } catch (error) {
        console.error('getPendingCampaigns Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load pending campaigns.' });
    }
};

exports.approveCampaign = async (req, res) => {
    try {
        const { campaignId } = req.body || {};
        if (!isValidObjectId(campaignId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const campaign = await Campaign.findById(campaignId).populate('createdBy', 'name email');
        if (!campaign) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }
        if (campaign.status === 'APPROVED') {
            return res.status(400).json({ status: 'fail', message: 'Campaign is already approved.' });
        }

        campaign.status = 'APPROVED';
        await campaign.save();

        await AuditLog.create({
            action: 'ADMIN_APPROVED_CAMPAIGN',
            performedBy: req.user._id,
            targetId: campaign._id,
            targetModel: 'Campaign',
            details: `Approved campaign: ${campaign.title}`
        });

        if (campaign.createdBy?._id) {
            await Notification.create({
                recipient: campaign.createdBy._id,
                title: 'Campaign Approved',
                message: `Your campaign "${campaign.title}" has been approved and is now live!`,
                type: 'CAMPAIGN_APPROVED',
                relatedId: campaign._id,
                relatedModel: 'Campaign'
            });

            sendConfirmationEmail(
                { donorEmail: campaign.createdBy.email, donorName: campaign.createdBy.name },
                null,
                `Great news! Your campaign "${campaign.title}" has been approved and is now live on CrowdHelp.`,
                'Campaign Approved - CrowdHelp'
            ).catch(() => {});
        }

        res.status(200).json({ status: 'success', message: 'Campaign approved successfully.' });
    } catch (error) {
        console.error('approveCampaign Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to approve campaign.' });
    }
};

exports.rejectCampaign = async (req, res) => {
    try {
        const { campaignId, adminRemarks } = req.body || {};
        if (!isValidObjectId(campaignId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const cleanRemarks = typeof adminRemarks === 'string' ? adminRemarks.trim() : '';
        if (!cleanRemarks) {
            return res.status(400).json({ status: 'fail', message: 'Please provide remarks for rejection.' });
        }

        const campaign = await Campaign.findById(campaignId).populate('createdBy', 'name email');
        if (!campaign) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        campaign.status = 'REJECTED';
        await campaign.save();

        await AuditLog.create({
            action: 'ADMIN_REJECTED_CAMPAIGN',
            performedBy: req.user._id,
            targetId: campaign._id,
            targetModel: 'Campaign',
            details: `Rejected campaign: ${campaign.title}. Reason: ${cleanRemarks}`
        });

        if (campaign.createdBy?._id) {
            await Notification.create({
                recipient: campaign.createdBy._id,
                title: 'Campaign Rejected',
                message: `Your campaign "${campaign.title}" was rejected. Reason: ${cleanRemarks}`,
                type: 'CAMPAIGN_REJECTED',
                relatedId: campaign._id,
                relatedModel: 'Campaign'
            });

            sendConfirmationEmail(
                { donorEmail: campaign.createdBy.email, donorName: campaign.createdBy.name },
                null,
                `Your campaign "${campaign.title}" has been rejected.\n\nReason: ${cleanRemarks}`,
                'Campaign Rejected - CrowdHelp'
            ).catch(() => {});
        }

        res.status(200).json({ status: 'success', message: 'Campaign rejected successfully.' });
    } catch (error) {
        console.error('rejectCampaign Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to reject campaign.' });
    }
};

/**
 * Get all campaigns for admin (including pending/rejected)
 */
exports.getAllCampaignsForAdmin = async (req, res) => {
    try {
        const campaigns = await Campaign.find()
            .sort('-createdAt')
            .populate('createdBy', 'name organizationName')
            .populate('ngoId', 'organizationName');
        res.status(200).json({ status: 'success', data: { campaigns } });
    } catch (error) {
        console.error('getAllCampaignsForAdmin Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load campaigns.' });
    }
};

/**
 * Audit Logs
 */
exports.getAuditLogs = async (req, res) => {
    try {
        const logs = await AuditLog.find()
            .sort('-createdAt')
            .populate('performedBy', 'name role')
            .limit(100);
        res.status(200).json({ status: 'success', data: { logs } });
    } catch (error) {
        console.error('getAuditLogs Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load audit logs.' });
    }
};

/**
 * Get all users with safe search and role filter
 */
exports.getAllUsers = async (req, res) => {
    try {
        const { search, role } = req.query;
        const query = {};

        if (role && ['USER', 'NGO', 'ADMIN'].includes(role)) {
            query.role = role;
        }
        if (search && typeof search === 'string' && search.trim()) {
            const safeSearch = escapeRegex(search.trim().slice(0, 100));
            query.$or = [
                { name: { $regex: safeSearch, $options: 'i' } },
                { email: { $regex: safeSearch, $options: 'i' } },
                { organizationName: { $regex: safeSearch, $options: 'i' } }
            ];
        }

        const users = await User.find(query)
            .select('-password -otp -otpExpires -otpAttempts -resetTokenHash -resetTokenExpires -passwordChangedAt')
            .sort('-createdAt');
        res.status(200).json({ status: 'success', data: { users } });
    } catch (error) {
        console.error('getAllUsers Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load users.' });
    }
};

/**
 * Get detailed user info
 */
exports.getUserDetails = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid user ID.' });
        }

        const user = await User.findById(id).select(
            '-password -otp -otpExpires -otpAttempts -resetTokenHash -resetTokenExpires -passwordChangedAt'
        );
        if (!user) {
            return res.status(404).json({ status: 'fail', message: 'User not found.' });
        }

        const donations = await Donation.find({ userId: id, status: 'completed' })
            .select('-razorpay_signature')
            .populate('campaignId', 'title');

        res.status(200).json({
            status: 'success',
            data: { user, donations }
        });
    } catch (error) {
        console.error('getUserDetails Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load user details.' });
    }
};

/**
 * Get advanced platform analytics (real DB data only)
 */
exports.getAdvancedAnalytics = async (req, res) => {
    try {
        const now = new Date();
        const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

        const [
            totalDonorsResult,
            totalCampaigns,
            totalNGOs,
            pendingNGOs,
            pendingCampaigns,
            totalAmountResult,
            monthlyStats,
            lastMonthlyStats,
            campaignStats,
            trend,
            openSupportCount
        ] = await Promise.all([
            Donation.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: '$userId' } },
                { $count: 'total' }
            ]),
            Campaign.countDocuments({ status: { $in: ['APPROVED', 'COMPLETED'] } }),
            User.countDocuments({ role: 'NGO', ngoStatus: 'APPROVED' }),
            NGOApplication.countDocuments({ status: 'PENDING' }),
            Campaign.countDocuments({ status: 'PENDING' }),
            Donation.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Donation.aggregate([
                { $match: { status: 'completed', createdAt: { $gte: startOfCurrentMonth } } },
                { $group: { _id: null, totalAmount: { $sum: '$amount' }, count: { $sum: 1 } } }
            ]),
            Donation.aggregate([
                { $match: { status: 'completed', createdAt: { $gte: startOfLastMonth, $lt: startOfCurrentMonth } } },
                { $group: { _id: null, totalAmount: { $sum: '$amount' }, count: { $sum: 1 } } }
            ]),
            Campaign.find().select('title currentAmount goalAmount status').limit(5).sort('-currentAmount'),
            Donation.aggregate([
                { $match: { status: 'completed', createdAt: { $gte: sixMonthsAgo } } },
                {
                    $group: {
                        _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
                        amount: { $sum: '$amount' }
                    }
                },
                { $sort: { '_id.year': 1, '_id.month': 1 } }
            ]),
            require('../models/SupportMessage').countDocuments({ status: 'NEW' })
        ]);

        const totalDonors = totalDonorsResult.length > 0 ? totalDonorsResult[0].total : 0;
        const totalAmountRaised = totalAmountResult.length > 0 ? totalAmountResult[0].total : 0;
        const currentMonthAmount = monthlyStats.length > 0 ? monthlyStats[0].totalAmount : 0;
        const lastMonthAmount = lastMonthlyStats.length > 0 ? lastMonthlyStats[0].totalAmount : 0;

        let growth = 0;
        if (lastMonthAmount > 0) {
            growth = ((currentMonthAmount - lastMonthAmount) / lastMonthAmount) * 100;
        } else if (currentMonthAmount > 0) {
            growth = 100;
        }

        res.status(200).json({
            status: 'success',
            data: {
                totalDonors,
                totalCampaigns,
                totalNGOs,
                totalAmountRaised,
                pendingNGOs,
                pendingCampaigns,
                openSupportMessages: openSupportCount,
                monthlyAmount: currentMonthAmount,
                monthlyCount: monthlyStats.length > 0 ? monthlyStats[0].count : 0,
                monthlyGrowth: growth.toFixed(1),
                campaignStats: campaignStats || [],
                trend: trend || []
            }
        });
    } catch (error) {
        console.error('getAdvancedAnalytics Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load analytics.' });
    }
};

/**
 * Export donations to CSV (protects against formula injection & masks anonymous donors)
 */
exports.exportDonations = async (req, res) => {
    try {
        const donations = await Donation.find({ status: 'completed' })
            .select('userId campaignId donorName donorEmail amount isAnonymous razorpay_order_id createdAt')
            .populate('userId', 'name email')
            .populate('campaignId', 'title')
            .lean();

        const fields = [
            {
                label: 'Donor Name',
                value: (row) => escapeCsvCell(row.isAnonymous ? 'Anonymous Donor' : (row.userId?.name || row.donorName))
            },
            {
                label: 'Donor Email',
                value: (row) => escapeCsvCell(row.isAnonymous ? 'Hidden' : (row.userId?.email || row.donorEmail))
            },
            { label: 'Campaign', value: (row) => escapeCsvCell(row.campaignId?.title || 'General Fund') },
            { label: 'Amount (INR)', value: 'amount' },
            { label: 'Order Reference', value: (row) => escapeCsvCell(row.razorpay_order_id) },
            { label: 'Date', value: (row) => new Date(row.createdAt).toISOString().split('T')[0] }
        ];

        const json2csvParser = new Parser({ fields });
        const csv = json2csvParser.parse(donations);

        res.header('Content-Type', 'text/csv; charset=utf-8');
        res.attachment('donations_export.csv');
        return res.send(csv);
    } catch (error) {
        console.error('exportDonations Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to export donations.' });
    }
};

exports.toggleUserBlock = async (req, res) => {
    try {
        const { userId } = req.body || {};
        if (!isValidObjectId(userId)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid user ID.' });
        }

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ status: 'fail', message: 'User not found.' });
        if (user.role === 'ADMIN') return res.status(400).json({ status: 'fail', message: 'Cannot block an admin account.' });

        user.isBlocked = !user.isBlocked;
        await user.save({ validateBeforeSave: false });

        await AuditLog.create({
            action: user.isBlocked ? 'USER_BLOCKED' : 'USER_ACTIVATED',
            performedBy: req.user._id,
            targetId: user._id,
            targetModel: 'User',
            details: `${user.isBlocked ? 'Blocked' : 'Activated'} user: ${user.email}`
        });

        res.status(200).json({
            status: 'success',
            message: `User ${user.isBlocked ? 'blocked' : 'unblocked'} successfully.`
        });
    } catch (error) {
        console.error('toggleUserBlock Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update user status.' });
    }
};

exports.getAllDonations = async (req, res) => {
    try {
        const donations = await Donation.find()
            .select('-razorpay_signature')
            .populate('userId', 'name email')
            .populate('campaignId', 'title')
            .sort('-createdAt');

        const sanitized = donations.map((d) => {
            const obj = d.toObject();
            if (obj.isAnonymous) {
                obj.donorName = 'Anonymous Donor';
                obj.donorEmail = 'Hidden (Anonymous)';
                obj.userId = null;
            }
            return obj;
        });

        res.status(200).json({ status: 'success', data: { donations: sanitized } });
    } catch (error) {
        console.error('getAllDonations Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load donations.' });
    }
};
