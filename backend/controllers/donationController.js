const Razorpay = require('razorpay');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { generateReceipt, receiptsDir } = require('../utils/pdfGenerator');
const { generateCertificate, certificatesDir } = require('../utils/certificateGenerator');
const { sendConfirmationEmail } = require('../utils/emailSender');
const { isValidObjectId } = require('../utils/sanitize');
const { safeEqual } = require('../config/jwt');

const MAX_DONATION_INR = 10000000; // ₹1 Crore safety ceiling per transaction

let razorpayInstance = null;
const getRazorpayClient = () => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_SECRET;
    if (!keyId || !keySecret) {
        return null;
    }
    if (!razorpayInstance) {
        razorpayInstance = new Razorpay({
            key_id: keyId,
            key_secret: keySecret
        });
    }
    return razorpayInstance;
};

/**
 * Streams a remote HTTPS PDF or sends a local PDF file securely as an attachment.
 */
const sendPdfFile = async (res, urlOrPath, downloadName) => {
    if (urlOrPath && (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://'))) {
        const response = await fetch(urlOrPath);
        if (!response.ok) {
            throw new Error(`Remote PDF unavailable (${response.status})`);
        }
        const arrayBuffer = await response.arrayBuffer();
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        return res.send(Buffer.from(arrayBuffer));
    }

    if (urlOrPath && fs.existsSync(urlOrPath)) {
        return res.download(urlOrPath, downloadName);
    }

    throw new Error('PDF file not found');
};

/**
 * Create a new order in Razorpay and save as pending in MongoDB
 */
exports.createOrder = async (req, res) => {
    try {
        const { amount, campaignId, isAnonymous } = req.body || {};

        if (!isValidObjectId(campaignId)) {
            return res.status(400).json({ status: 'fail', message: 'A valid Campaign ID is required.' });
        }

        const numericAmount = Number(amount);
        if (!Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > MAX_DONATION_INR) {
            return res.status(400).json({
                status: 'fail',
                message: `Donation amount must be a valid number between INR 1 and INR ${MAX_DONATION_INR.toLocaleString('en-IN')}.`
            });
        }

        // Convert to smallest currency unit (paise) safely without floating-point errors
        const amountInPaise = Math.round(numericAmount * 100);
        const normalizedAmountINR = amountInPaise / 100;

        const campaign = await Campaign.findById(campaignId);
        if (!campaign) {
            return res.status(404).json({ status: 'fail', message: 'Campaign not found.' });
        }
        if (campaign.status !== 'APPROVED') {
            return res.status(400).json({
                status: 'fail',
                message: 'This campaign is not currently accepting donations.'
            });
        }
        if (campaign.endDate && new Date(campaign.endDate).getTime() < Date.now()) {
            return res.status(400).json({
                status: 'fail',
                message: 'This campaign has already ended.'
            });
        }

        const razorpay = getRazorpayClient();
        if (!razorpay) {
            return res.status(503).json({
                status: 'error',
                message: 'Payment gateway is not configured. Please contact support.'
            });
        }

        const options = {
            amount: amountInPaise,
            currency: 'INR',
            receipt: `rcpt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
        };

        const order = await razorpay.orders.create(options);

        const ngoId = campaign.ngoId || (campaign.createdByRole === 'NGO' ? campaign.createdBy : null);

        await Donation.create({
            userId: req.user._id,
            campaignId: campaign._id,
            ngoId,
            donorName: req.user.name,
            donorEmail: req.user.email,
            amount: normalizedAmountINR,
            isAnonymous: Boolean(isAnonymous),
            razorpay_order_id: order.id,
            status: 'pending'
        });

        res.status(200).json({
            ...order,
            keyId: process.env.RAZORPAY_KEY_ID,
            donorName: req.user.name,
            donorEmail: req.user.email
        });
    } catch (error) {
        console.error('Create Order Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error creating payment order.' });
    }
};

/**
 * Verify Razorpay payment signature securely and idempotently.
 * - Requires authenticated user matching donation.userId.
 * - Uses constant-time HMAC comparison.
 * - Atomically transitions pending -> completed so duplicates never double-increment amounts.
 * - Isolates receipt/certificate/email failures from payment status.
 */
exports.verifyPayment = async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

        if (
            typeof razorpay_order_id !== 'string' || !razorpay_order_id.trim() ||
            typeof razorpay_payment_id !== 'string' || !razorpay_payment_id.trim() ||
            typeof razorpay_signature !== 'string' || !razorpay_signature.trim()
        ) {
            return res.status(400).json({
                status: 'fail',
                message: 'Missing required payment verification fields.'
            });
        }

        const keySecret = process.env.RAZORPAY_SECRET;
        if (!keySecret) {
            return res.status(503).json({
                status: 'error',
                message: 'Payment verification service is not configured.'
            });
        }

        const orderId = razorpay_order_id.trim();
        const paymentId = razorpay_payment_id.trim();
        const signature = razorpay_signature.trim();

        const existingDonation = await Donation.findOne({ razorpay_order_id: orderId });
        if (!existingDonation) {
            return res.status(404).json({ status: 'fail', message: 'Donation record not found.' });
        }

        // Enforce ownership: only the donor who initiated the order can verify it
        if (String(existingDonation.userId) !== String(req.user._id)) {
            return res.status(403).json({
                status: 'fail',
                message: 'You are not authorized to verify this payment.'
            });
        }

        const payload = `${orderId}|${paymentId}`;
        const expectedSignature = crypto
            .createHmac('sha256', keySecret)
            .update(payload)
            .digest('hex');

        const isAuthentic = safeEqual(expectedSignature, signature);

        if (!isAuthentic) {
            // Only transition pending donations to failed; never downgrade a completed donation!
            await Donation.findOneAndUpdate(
                { _id: existingDonation._id, status: 'pending' },
                { status: 'failed' }
            );
            return res.status(400).json({
                status: 'fail',
                message: 'Invalid payment signature. Verification failed.'
            });
        }

        // Atomic pending -> completed transition guarantees strict idempotency under concurrency
        const donation = await Donation.findOneAndUpdate(
            {
                _id: existingDonation._id,
                userId: req.user._id,
                status: 'pending'
            },
            {
                razorpay_payment_id: paymentId,
                razorpay_signature: signature,
                status: 'completed'
            },
            { new: true }
        );

        if (!donation) {
            // Already processed earlier (idempotent retry)
            const current = await Donation.findById(existingDonation._id);
            if (current && current.status === 'completed') {
                return res.status(200).json({
                    status: 'success',
                    message: 'Payment Verified Successfully',
                    alreadyProcessed: true,
                    donationId: current._id
                });
            }
            return res.status(409).json({
                status: 'fail',
                message: 'Payment cannot be verified in its current status.'
            });
        }

        // Atomically increment campaign amount (only executes once per order)
        let campaign = null;
        try {
            campaign = await Campaign.findByIdAndUpdate(
                donation.campaignId,
                { $inc: { currentAmount: donation.amount } },
                { new: true }
            ).populate('createdBy', 'name email');

            if (campaign) {
                // Atomically transition to COMPLETED if goal met (prevents duplicate GOAL_ACHIEVED alerts)
                if (campaign.currentAmount >= campaign.goalAmount && campaign.status === 'APPROVED') {
                    const completedCampaign = await Campaign.findOneAndUpdate(
                        { _id: campaign._id, status: 'APPROVED' },
                        { status: 'COMPLETED' },
                        { new: true }
                    );

                    if (completedCampaign && campaign.createdBy?._id) {
                        await Notification.create({
                            recipient: campaign.createdBy._id,
                            title: 'Campaign Goal Achieved!',
                            message: `Congratulations! Your campaign "${campaign.title}" has reached its goal of INR ${campaign.goalAmount.toLocaleString('en-IN')}.`,
                            type: 'GOAL_ACHIEVED',
                            relatedId: campaign._id,
                            relatedModel: 'Campaign'
                        });

                        sendConfirmationEmail(
                            { donorEmail: campaign.createdBy.email, donorName: campaign.createdBy.name },
                            null,
                            `Congratulations! Your campaign "${campaign.title}" has reached its goal of INR ${campaign.goalAmount.toLocaleString('en-IN')}.\n\nTotal raised: INR ${campaign.currentAmount.toLocaleString('en-IN')}.`,
                            'Campaign Goal Achieved! - CrowdHelp'
                        ).catch(() => {});
                    }
                }

                // Notify campaign creator (mask amount only? Keep donor private if anonymous)
                if (campaign.createdBy?._id) {
                    const donorLabel = donation.isAnonymous ? 'an anonymous donor' : donation.donorName;
                    await Notification.create({
                        recipient: campaign.createdBy._id,
                        title: 'New Donation Received',
                        message: `You received a donation of INR ${donation.amount.toLocaleString('en-IN')} from ${donorLabel} for "${campaign.title}".`,
                        type: 'DONATION_RECEIVED',
                        relatedId: donation._id,
                        relatedModel: 'Donation'
                    });
                }
            }

            // Notify donor
            await Notification.create({
                recipient: donation.userId,
                title: 'Donation Successful',
                message: `Thank you for your donation of INR ${donation.amount.toLocaleString('en-IN')} to "${campaign?.title || 'our campaign'}".`,
                type: 'GENERAL',
                relatedId: donation._id,
                relatedModel: 'Donation'
            });
        } catch (sideEffectErr) {
            console.error('Post-payment campaign/notification error:', sideEffectErr.message);
        }

        // Generate Receipt & Certificate in isolated try/catch so failures never corrupt donation status
        let pdfUrl = null;
        let certUrl = null;
        try {
            pdfUrl = await generateReceipt(donation, campaign);
        } catch (receiptErr) {
            console.error('Receipt generation failed (non-fatal):', receiptErr.message);
        }

        try {
            certUrl = await generateCertificate(donation, campaign);
        } catch (certErr) {
            console.error('Certificate generation failed (non-fatal):', certErr.message);
        }

        const artifactUpdates = {};
        if (pdfUrl) artifactUpdates.receiptUrl = pdfUrl;
        if (certUrl) artifactUpdates.certificateUrl = certUrl;
        if (Object.keys(artifactUpdates).length > 0) {
            await Donation.findByIdAndUpdate(donation._id, artifactUpdates).catch(() => {});
        }

        // Add certificate ID uniquely to user record
        await User.findByIdAndUpdate(donation.userId, {
            $addToSet: { certificates: String(donation._id) }
        }).catch(() => {});

        // Send confirmation email (best-effort)
        sendConfirmationEmail(donation, pdfUrl).catch(() => {});

        res.status(200).json({
            status: 'success',
            message: 'Payment Verified Successfully',
            donationId: donation._id,
            receiptAvailable: Boolean(pdfUrl),
            certificateAvailable: Boolean(certUrl)
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                status: 'fail',
                message: 'This payment ID has already been processed.'
            });
        }
        console.error('Verify Payment Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error verifying payment.' });
    }
};

/**
 * Get Public Donor Wall (strictly masks anonymous donors, never exposes emails/payment IDs)
 */
exports.getDonorWall = async (req, res) => {
    try {
        const donations = await Donation.find({ status: 'completed' })
            .select('donorName amount isAnonymous campaignId createdAt')
            .populate('campaignId', 'title')
            .sort('-createdAt')
            .limit(50)
            .lean();

        const donorWall = donations.map((d) => ({
            _id: d._id,
            donorName: d.isAnonymous ? 'Anonymous Donor' : d.donorName,
            isAnonymous: Boolean(d.isAnonymous),
            campaignTitle: d.campaignId ? d.campaignId.title : 'General Fund',
            amount: d.amount,
            date: d.createdAt
        }));

        res.status(200).json({ status: 'success', data: { donorWall } });
    } catch (error) {
        console.error('getDonorWall Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load donor wall.' });
    }
};

/**
 * Get Public Leaderboard (Top Non-Anonymous Donors — never exposes donor emails)
 */
exports.getLeaderboard = async (req, res) => {
    try {
        const [leaderboard, statsAggregation] = await Promise.all([
            Donation.aggregate([
                { $match: { status: 'completed', isAnonymous: { $ne: true } } },
                {
                    $group: {
                        _id: '$userId',
                        totalDonated: { $sum: '$amount' },
                        donationCount: { $sum: 1 },
                        donorName: { $first: '$donorName' },
                        lastDonationDate: { $max: '$createdAt' }
                    }
                },
                {
                    $lookup: {
                        from: 'users',
                        localField: '_id',
                        foreignField: '_id',
                        as: 'user'
                    }
                },
                { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 1,
                        totalDonated: 1,
                        donationCount: 1,
                        lastDonationDate: 1,
                        donorName: { $ifNull: ['$user.name', '$donorName'] },
                        profileImage: { $ifNull: ['$user.profileImage', ''] }
                    }
                },
                { $sort: { totalDonated: -1 } },
                { $limit: 20 }
            ]),
            // Platform stats include ALL completed donations (including anonymous)
            Donation.aggregate([
                { $match: { status: 'completed' } },
                {
                    $group: {
                        _id: null,
                        totalRaised: { $sum: '$amount' },
                        totalDonations: { $sum: 1 },
                        uniqueDonors: { $addToSet: '$userId' }
                    }
                }
            ])
        ]);

        const rankedLeaderboard = leaderboard.map((item, index) => {
            let tier = 'Bronze Friend';
            let tierIcon = '🥉';
            let badgeClass = 'badge-bronze';

            if (item.totalDonated >= 50000) {
                tier = 'Diamond Champion';
                tierIcon = '👑';
                badgeClass = 'badge-diamond';
            } else if (item.totalDonated >= 25000) {
                tier = 'Platinum Guardian';
                tierIcon = '💎';
                badgeClass = 'badge-platinum';
            } else if (item.totalDonated >= 10000) {
                tier = 'Gold Benefactor';
                tierIcon = '🥇';
                badgeClass = 'badge-gold';
            } else if (item.totalDonated >= 5000) {
                tier = 'Silver Supporter';
                tierIcon = '🥈';
                badgeClass = 'badge-silver';
            }

            return {
                ...item,
                rank: index + 1,
                tier,
                tierIcon,
                badgeClass
            };
        });

        const stats =
            statsAggregation.length > 0
                ? {
                    totalRaised: statsAggregation[0].totalRaised,
                    totalDonations: statsAggregation[0].totalDonations,
                    totalDonors: statsAggregation[0].uniqueDonors.length
                }
                : { totalRaised: 0, totalDonations: 0, totalDonors: 0 };

        res.status(200).json({
            status: 'success',
            data: { leaderboard: rankedLeaderboard, stats }
        });
    } catch (error) {
        console.error('getLeaderboard Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load leaderboard.' });
    }
};

/**
 * Get current authenticated user's completed donations
 */
exports.getMyDonations = async (req, res) => {
    try {
        const donations = await Donation.find({ userId: req.user._id, status: 'completed' })
            .select('-razorpay_signature')
            .populate('campaignId', 'title')
            .populate('ngoId', 'organizationName')
            .sort('-createdAt');
        res.status(200).json({ status: 'success', data: { donations } });
    } catch (error) {
        console.error('getMyDonations Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load your donations.' });
    }
};

/**
 * Get all completed donations (ADMIN ONLY — masks anonymous donors, excludes signatures)
 */
exports.getDonations = async (req, res) => {
    try {
        const donations = await Donation.find({ status: 'completed' })
            .select('-razorpay_signature')
            .populate('campaignId', 'title')
            .populate('userId', 'name email')
            .sort({ createdAt: -1 });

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
        console.error('getDonations Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error fetching donations.' });
    }
};

/**
 * Download Receipt PDF (Protected: owner or ADMIN only)
 */
exports.downloadReceipt = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid donation ID.' });
        }

        const donation = await Donation.findById(id).populate('campaignId', 'title');
        if (!donation || donation.status !== 'completed') {
            return res.status(404).json({ status: 'fail', message: 'Receipt not found.' });
        }

        const isOwner = String(donation.userId) === String(req.user._id);
        const isAdmin = req.user.role === 'ADMIN';
        if (!isOwner && !isAdmin) {
            return res.status(403).json({
                status: 'fail',
                message: 'You are not authorized to download this receipt.'
            });
        }

        const downloadName = `CrowdHelp_Receipt_${donation._id}.pdf`;
        const localPath = path.join(receiptsDir, `receipt_${donation._id}.pdf`);

        // 1. Try existing remote URL or stored path
        if (donation.receiptUrl && donation.receiptUrl.startsWith('http')) {
            try {
                return await sendPdfFile(res, donation.receiptUrl, downloadName);
            } catch {
                // Fall through to regenerate
            }
        }

        // 2. Try existing local file
        if (fs.existsSync(localPath)) {
            return await sendPdfFile(res, localPath, downloadName);
        }

        // 3. Regenerate cleanly
        const generated = await generateReceipt(donation, donation.campaignId);
        await Donation.findByIdAndUpdate(donation._id, { receiptUrl: generated }).catch(() => {});
        return await sendPdfFile(res, generated, downloadName);
    } catch (error) {
        console.error('downloadReceipt Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error downloading receipt.' });
    }
};

/**
 * Download Certificate PDF (Protected: owner or ADMIN only)
 */
exports.downloadCertificate = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid donation ID.' });
        }

        const donation = await Donation.findById(id).populate('campaignId', 'title');
        if (!donation || donation.status !== 'completed') {
            return res.status(404).json({ status: 'fail', message: 'Certificate not found.' });
        }

        const isOwner = String(donation.userId) === String(req.user._id);
        const isAdmin = req.user.role === 'ADMIN';
        if (!isOwner && !isAdmin) {
            return res.status(403).json({
                status: 'fail',
                message: 'You are not authorized to download this certificate.'
            });
        }

        const downloadName = `CrowdHelp_Certificate_${donation._id}.pdf`;
        const localPath = path.join(certificatesDir, `certificate_${donation._id}.pdf`);

        if (donation.certificateUrl && donation.certificateUrl.startsWith('http')) {
            try {
                return await sendPdfFile(res, donation.certificateUrl, downloadName);
            } catch {
                // Fall through to regenerate
            }
        }

        if (fs.existsSync(localPath)) {
            return await sendPdfFile(res, localPath, downloadName);
        }

        const generated = await generateCertificate(donation, donation.campaignId);
        await Donation.findByIdAndUpdate(donation._id, { certificateUrl: generated }).catch(() => {});
        return await sendPdfFile(res, generated, downloadName);
    } catch (error) {
        console.error('downloadCertificate Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Error downloading certificate.' });
    }
};
