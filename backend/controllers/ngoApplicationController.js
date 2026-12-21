const NGOApplication = require('../models/NGOApplication');
const User = require('../models/User');
const { sendConfirmationEmail } = require('../utils/emailSender');
const { sanitizeUrl } = require('../utils/sanitize');
const { resolveUploadedFileUrl, cleanupRequestFiles } = require('../utils/multerConfig');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Submit an NGO application (Single canonical workflow)
 */
exports.submitApplication = async (req, res) => {
    try {
        if (req.user.role === 'ADMIN') {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'Admin accounts cannot apply as NGOs.'
            });
        }

        if (req.user.role === 'NGO' && req.user.ngoStatus === 'APPROVED') {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'Your organization is already an approved NGO.'
            });
        }

        const body = req.body || {};
        const organizationName = String(body.organizationName || '').trim();
        const description = String(body.description || body.organizationDescription || '').trim();
        const registrationNumber = String(body.registrationNumber || '').trim();
        const email = String(body.email || body.organizationEmail || '').toLowerCase().trim();
        const phone = String(body.phone || body.organizationPhone || '').trim();
        const website = sanitizeUrl(body.website || '');
        const address = String(body.address || '').trim();

        if (!organizationName || !description || !registrationNumber || !email || !phone || !address) {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide all required fields: organization name, description, registration number, email, phone, and address.'
            });
        }

        if (!EMAIL_REGEX.test(email)) {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid organization email address.'
            });
        }

        // Check if user already has a pending or approved application
        const existingApp = await NGOApplication.findOne({
            userId: req.user._id,
            status: { $in: ['PENDING', 'APPROVED'] }
        });

        if (existingApp) {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'You already have a pending or approved NGO application.'
            });
        }

        // Check if registration number is already used
        const regNumExists = await NGOApplication.findOne({ registrationNumber });
        if (regNumExists) {
            cleanupRequestFiles(req);
            return res.status(400).json({
                status: 'fail',
                message: 'This registration number is already registered with another application.'
            });
        }

        const applicationData = {
            userId: req.user._id,
            organizationName,
            description,
            registrationNumber,
            email,
            phone,
            website,
            address,
            status: 'PENDING'
        };

        // Handle uploaded logo and certificate safely (supports both .fields() and single logo)
        const logoFile = req.files?.logo?.[0] || (req.file?.fieldname === 'organizationLogo' ? req.file : null);
        const certFile = req.files?.certificate?.[0] || null;

        if (logoFile) {
            applicationData.logo = await resolveUploadedFileUrl(logoFile, 'crowdhelp_ngo_logos');
        }
        if (certFile) {
            applicationData.certificate = await resolveUploadedFileUrl(certFile, 'crowdhelp_ngo_docs');
        }

        const application = await NGOApplication.create(applicationData);

        // Keep user's ngoStatus synchronized with the application record
        await User.findByIdAndUpdate(req.user._id, {
            ngoStatus: 'PENDING',
            organizationName
        });

        sendConfirmationEmail(
            { donorEmail: req.user.email, donorName: req.user.name },
            null,
            `Thank you for applying to become an NGO partner on CrowdHelp. Your application for "${organizationName}" (Reg No: ${registrationNumber}) has been received and is currently under review.`,
            'NGO Application Received - CrowdHelp'
        ).catch(() => {});

        res.status(201).json({
            status: 'success',
            message: 'NGO application submitted successfully. Please wait for admin approval.',
            data: { application }
        });
    } catch (error) {
        cleanupRequestFiles(req);
        if (error.code === 11000) {
            return res.status(400).json({
                status: 'fail',
                message: 'This registration number is already in use.'
            });
        }
        console.error('NGO Application Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to submit NGO application.' });
    }
};

/**
 * Get current user's latest NGO application
 */
exports.getMyApplication = async (req, res) => {
    try {
        const application = await NGOApplication.findOne({ userId: req.user._id }).sort('-createdAt');
        res.status(200).json({
            status: 'success',
            data: { application }
        });
    } catch (error) {
        console.error('getMyApplication Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to fetch NGO application.' });
    }
};
