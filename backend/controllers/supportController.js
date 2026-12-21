const SupportMessage = require('../models/SupportMessage');
const { isValidObjectId } = require('../utils/sanitize');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED'];

/**
 * Submit a support message (public or authenticated)
 */
exports.submitSupportMessage = async (req, res) => {
    try {
        const { name, email, subject, message } = req.body || {};

        const cleanName = String(name || '').trim();
        const cleanEmail = String(email || '').toLowerCase().trim();
        const cleanSubject = String(subject || '').trim();
        const cleanMessage = String(message || '').trim();

        if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide your name, email, subject, and message.'
            });
        }

        if (!EMAIL_REGEX.test(cleanEmail)) {
            return res.status(400).json({
                status: 'fail',
                message: 'Please provide a valid email address.'
            });
        }

        if (cleanMessage.length > 3000) {
            return res.status(400).json({
                status: 'fail',
                message: 'Message must be 3000 characters or fewer.'
            });
        }

        const supportMessage = await SupportMessage.create({
            name: cleanName.slice(0, 100),
            email: cleanEmail,
            subject: cleanSubject.slice(0, 200),
            message: cleanMessage,
            userId: req.user ? req.user._id : null
        });

        res.status(201).json({
            status: 'success',
            message: 'Support message submitted successfully. We will get back to you soon.',
            data: { supportMessage }
        });
    } catch (error) {
        console.error('submitSupportMessage Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to submit support message.' });
    }
};

/**
 * Get all support messages (Admin Only)
 */
exports.getAllSupportMessages = async (req, res) => {
    try {
        const messages = await SupportMessage.find()
            .sort('-createdAt')
            .populate('userId', 'name email');
        res.status(200).json({ status: 'success', data: { messages } });
    } catch (error) {
        console.error('getAllSupportMessages Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load support messages.' });
    }
};

/**
 * Update support message status (Admin Only)
 */
exports.updateMessageStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};

        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid message ID.' });
        }

        if (!ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({
                status: 'fail',
                message: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}`
            });
        }

        const message = await SupportMessage.findByIdAndUpdate(
            id,
            { status },
            { new: true, runValidators: true }
        );

        if (!message) {
            return res.status(404).json({ status: 'fail', message: 'Support message not found.' });
        }

        res.status(200).json({ status: 'success', data: { message } });
    } catch (error) {
        console.error('updateMessageStatus Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update support message status.' });
    }
};
