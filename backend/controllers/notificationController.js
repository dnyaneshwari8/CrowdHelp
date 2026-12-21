const Notification = require('../models/Notification');
const { isValidObjectId } = require('../utils/sanitize');

exports.getNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({ recipient: req.user._id })
            .sort('-createdAt')
            .limit(50);

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            status: 'success',
            data: { notifications, unreadCount }
        });
    } catch (error) {
        console.error('getNotifications Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to load notifications.' });
    }
};

exports.markAsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { recipient: req.user._id, isRead: false },
            { isRead: true }
        );
        res.status(200).json({ status: 'success', message: 'Notifications marked as read.' });
    } catch (error) {
        console.error('markAsRead Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to mark notifications as read.' });
    }
};

exports.markOneAsRead = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ status: 'fail', message: 'Invalid notification ID.' });
        }

        const notification = await Notification.findOneAndUpdate(
            { _id: id, recipient: req.user._id },
            { isRead: true },
            { new: true }
        );
        if (!notification) {
            return res.status(404).json({ status: 'fail', message: 'Notification not found.' });
        }
        res.status(200).json({ status: 'success', data: { notification } });
    } catch (error) {
        console.error('markOneAsRead Error:', error.message);
        res.status(500).json({ status: 'error', message: 'Failed to update notification.' });
    }
};
