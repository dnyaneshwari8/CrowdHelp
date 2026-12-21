const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const { escapeRegex, isValidObjectId } = require('../utils/sanitize');
const { resolveUploadedFileUrl, cleanupRequestFiles } = require('../utils/multerConfig');

const ALLOWED_CATEGORIES = ['Education', 'Health', 'Environment', 'Animal Welfare', 'Disaster Relief', 'Other'];
const ALLOWED_ADMIN_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'COMPLETED', 'PAUSED'];

const computeDaysLeft = (endDate) => {
    if (!endDate) return 0;
    const diffMs = new Date(endDate).getTime() - Date.now();
    if (isNaN(diffMs) || diffMs <= 0) return 0;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
};

const formatCampaignPublic = (campaign, donorsCount = 0) => {
    const obj = campaign.toObject ? campaign.toObject() : { ...campaign };
    obj.ngoName = obj.createdBy?.organizationName || obj.ngoId?.organizationName || obj.createdBy?.name || 'Verified Organizer';
    obj.daysLeft = computeDaysLeft(obj.endDate);
    obj.donorsCount = donorsCount;
    return obj;
};

/**
 * Get all approved/active campaigns with search, filtering, and pagination
 */
exports.getAllCampaigns = async (req, res) => {
    try {
        const { category, search, sort } = req.query;
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 9, 1), 50);

        const query = { status: 'APPROVED' };

        if (category && category !== 'All') {
            if (ALLOWED_CATEGORIES.includes(category)) {
                query.category = category;
            } else {
                return res.status(200).json({
                    status: 'success',
                    results: 0,
                    total: 0,
                    pages: 0,
                    data: { campaigns: [] }
                });
            }
        }

        if (search && typeof search === 'string' && search.trim()) {
            const safeSearch = escapeRegex(search.trim().slice(0, 100));
            query.$or = [
                { title: { $regex: safeSearch, $options: 'i' } },
                { description: { $regex: safeSearch, $options: 'i' } }
            ];
        }

        let sortQuery = '-createdAt';
        if (sort === 'oldest') sortQuery = 'createdAt';
        if (sort === 'goal_high') sortQuery = '-goalAmount';
        if (sort === 'goal_low') sortQuery = 'goalAmount';
        if (sort === 'most_raised') sortQuery = '-currentAmount';

        const skip = (page - 1) * limit;

        const [campaigns, total] = await Promise.all([
            Campaign.find(query)
                .sort(sortQuery)
                .skip(skip)
                .limit(limit)
                .populate('createdBy', 'name organizationName organizationLogo')
                .populate('ngoId', 'organizationName organizationLogo'),
            Campaign.countDocuments(query)
        ]);

        // Real donor counts per campaign
        const campaignIds = campaigns.map((c) => c._id);
        const donorCounts = await Donation.aggregate([
            { $match: { campaignId: { $in: campaignIds }, status: 'completed' } },
            { $group: { _id: '$campaignId', uniqueDonors: { $addToSet: '$userId' } } },
            { $project: { count: { $size: '$uniqueDonors' } } }
        ]);
        const donorCountMap = new Map(donorCounts.map((d) => [String(d._id), d.count]));

        const formattedCampaigns = campaigns.map((c) =>
            formatCampaignPublic(c, donorCountMap.get(String(c._id)) || 0)
        );

        res.status(200).json({
            status: 'success',
            results: formattedCampaigns.length,
            total,
            pages: Math.ceil(total / limit),
            data: { campaigns: formattedCampaigns }
        });
    } catch (error) {
        console.error('getAllCampaigns error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load campaigns.' });
    }
};

/**
 * Get campaign by ID (with real donor count and days left)
 */
exports.getCampaignById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const campaign = await Campaign.findById(id)
            .populate('createdBy', 'name organizationName organizationLogo organizationDescription')
            .populate('ngoId', 'organizationName organizationLogo');

        if (!campaign) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        // Only allow public access to APPROVED or COMPLETED campaigns;
        // owner and ADMIN can view PENDING/REJECTED/PAUSED campaigns.
        const isPublicStatus = ['APPROVED', 'COMPLETED'].includes(campaign.status);
        const isAdmin = req.user?.role === 'ADMIN';
        const isOwner = req.user && campaign.createdBy && String(campaign.createdBy._id) === String(req.user._id);

        if (!isPublicStatus && !isAdmin && !isOwner) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        const donorAgg = await Donation.aggregate([
            { $match: { campaignId: campaign._id, status: 'completed' } },
            { $group: { _id: null, uniqueDonors: { $addToSet: '$userId' }, donationCount: { $sum: 1 } } }
        ]);
        const donorsCount = donorAgg.length > 0 ? donorAgg[0].uniqueDonors.length : 0;

        res.status(200).json({
            status: 'success',
            data: { campaign: formatCampaignPublic(campaign, donorsCount) }
        });
    } catch (error) {
        console.error('getCampaignById error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load campaign details.' });
    }
};

/**
 * Public recent donors list for a specific campaign (strictly masks anonymous donors)
 */
exports.getCampaignRecentDonors = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const donations = await Donation.find({ campaignId: id, status: 'completed' })
            .select('donorName amount isAnonymous createdAt')
            .sort('-createdAt')
            .limit(10)
            .lean();

        const recentDonors = donations.map((d) => ({
            _id: d._id,
            donorName: d.isAnonymous ? 'Anonymous Donor' : d.donorName,
            amount: d.amount,
            isAnonymous: !!d.isAnonymous,
            createdAt: d.createdAt
        }));

        res.status(200).json({
            status: 'success',
            data: { donors: recentDonors }
        });
    } catch (error) {
        console.error('getCampaignRecentDonors error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load recent donors.' });
    }
};

/**
 * Create new campaign (Admin or Approved NGO)
 */
exports.createCampaign = async (req, res) => {
    try {
        const { title, description, category, goalAmount, startDate, endDate } = req.body || {};

        const missing = [];
        if (!title || !String(title).trim()) missing.push('title');
        if (!description || !String(description).trim()) missing.push('description');
        if (!category || !ALLOWED_CATEGORIES.includes(category)) missing.push('valid category');
        if (goalAmount === undefined || goalAmount === null || goalAmount === '') missing.push('goalAmount');
        if (!startDate) missing.push('startDate');
        if (!endDate) missing.push('endDate');

        if (missing.length > 0) {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: `The following fields are required or invalid: ${missing.join(', ')}`,
                missingFields: missing
            });
        }

        const cleanTitle = String(title).trim();
        const cleanDescription = String(description).trim();
        const numericGoal = Number(goalAmount);
        const sDate = new Date(startDate);
        const eDate = new Date(endDate);

        if (cleanTitle.length < 5 || cleanTitle.length > 150) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'Title must be between 5 and 150 characters.' });
        }

        if (cleanDescription.length < 20 || cleanDescription.length > 5000) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'Description must be between 20 and 5000 characters.' });
        }

        if (!Number.isFinite(numericGoal) || numericGoal < 100) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'Goal amount must be a valid number of at least INR 100.' });
        }

        if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'Please provide valid start and end dates.' });
        }

        if (eDate <= sDate) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'End date must be after start date.' });
        }

        if (!req.file) {
            return res.status(400).json({ status: 'fail', message: 'Please upload a campaign image.' });
        }

        const imageUrl = await resolveUploadedFileUrl(req.file, 'crowdhelp_campaigns');

        const role = req.user.role;
        const status = role === 'ADMIN' ? 'APPROVED' : 'PENDING';

        const campaignData = {
            title: cleanTitle,
            description: cleanDescription,
            category,
            goalAmount: numericGoal,
            currentAmount: 0,
            startDate: sDate,
            endDate: eDate,
            image: imageUrl,
            createdBy: req.user._id,
            createdByRole: role,
            status
        };

        if (role === 'NGO') {
            campaignData.ngoId = req.user._id;
        }

        const campaign = await Campaign.create(campaignData);

        res.status(201).json({
            status: 'success',
            data: { campaign }
        });
    } catch (error) {
        cleanupRequestFiles(req);
        if (error.name === 'ValidationError') {
            return res.status(400).json({
                status: 'fail',
                message: Object.values(error.errors).map((e) => e.message).join(', ')
            });
        }
        console.error('Campaign creation error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error creating campaign.' });
    }
};

/**
 * Update campaign (Admin or owning approved NGO only)
 * Uses explicit field allowlist to prevent mass assignment (cannot modify currentAmount, createdBy, or self-approve).
 */
exports.updateCampaign = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const campaign = await Campaign.findById(id);
        if (!campaign) {
            cleanupRequestFiles(req);
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        const isAdmin = req.user.role === 'ADMIN';
        const isOwner = String(campaign.createdBy) === String(req.user._id);

        if (!isAdmin && !isOwner) {
            cleanupRequestFiles(req);
            return res.status(403).json({
                status: 'fail',
                message: 'You are not authorized to modify this campaign.'
            });
        }

        const { title, description, category, goalAmount, startDate, endDate, status } = req.body || {};
        const updateData = {};

        if (title !== undefined) {
            const cleanTitle = String(title).trim();
            if (cleanTitle.length < 5 || cleanTitle.length > 150) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Title must be between 5 and 150 characters.' });
            }
            updateData.title = cleanTitle;
        }

        if (description !== undefined) {
            const cleanDesc = String(description).trim();
            if (cleanDesc.length < 20 || cleanDesc.length > 5000) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Description must be between 20 and 5000 characters.' });
            }
            updateData.description = cleanDesc;
        }

        if (category !== undefined) {
            if (!ALLOWED_CATEGORIES.includes(category)) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Invalid campaign category.' });
            }
            updateData.category = category;
        }

        if (goalAmount !== undefined && goalAmount !== '') {
            const numericGoal = Number(goalAmount);
            if (!Number.isFinite(numericGoal) || numericGoal < 100) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Goal amount must be a valid number of at least INR 100.' });
            }
            updateData.goalAmount = numericGoal;
        }

        const nextStart = startDate ? new Date(startDate) : campaign.startDate;
        const nextEnd = endDate ? new Date(endDate) : campaign.endDate;

        if (startDate !== undefined) {
            if (isNaN(nextStart.getTime())) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Invalid start date.' });
            }
            updateData.startDate = nextStart;
        }

        if (endDate !== undefined) {
            if (isNaN(nextEnd.getTime())) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Invalid end date.' });
            }
            updateData.endDate = nextEnd;
        }

        if (nextEnd <= nextStart) {
            cleanupRequestFiles(req);
            return res.status(400).json({ status: 'fail', message: 'End date must be after start date.' });
        }

        // Only admins may change campaign status
        if (status !== undefined) {
            if (!isAdmin) {
                cleanupRequestFiles(req);
                return res.status(403).json({
                    status: 'fail',
                    message: 'Only administrators can change campaign approval status.'
                });
            }
            if (!ALLOWED_ADMIN_STATUSES.includes(status)) {
                cleanupRequestFiles(req);
                return res.status(400).json({ status: 'fail', message: 'Invalid campaign status.' });
            }
            updateData.status = status;
        }

        if (req.file) {
            updateData.image = await resolveUploadedFileUrl(req.file, 'crowdhelp_campaigns');
        }

        const updatedCampaign = await Campaign.findByIdAndUpdate(id, updateData, {
            new: true,
            runValidators: true
        }).populate('createdBy', 'name organizationName');

        res.status(200).json({ status: 'success', data: { campaign: updatedCampaign } });
    } catch (error) {
        cleanupRequestFiles(req);
        if (error.name === 'ValidationError') {
            return res.status(400).json({
                status: 'fail',
                message: Object.values(error.errors).map((e) => e.message).join(', ')
            });
        }
        console.error('updateCampaign error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error updating campaign.' });
    }
};

/**
 * Delete campaign (Admin Only)
 */
exports.deleteCampaign = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid campaign ID.' });
        }

        const campaign = await Campaign.findByIdAndDelete(id);
        if (!campaign) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }

        res.status(200).json({ status: 'success', message: 'Campaign deleted successfully.' });
    } catch (error) {
        console.error('deleteCampaign error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error deleting campaign.' });
    }
};
