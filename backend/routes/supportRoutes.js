const express = require('express');
const router = express.Router();
const supportController = require('../controllers/supportController');
const { protect, optionalProtect, restrictTo } = require('../middleware/authMiddleware');
const { supportLimiter } = require('../middleware/rateLimitMiddleware');

// Public route to submit support message (attaches req.user when authenticated)
router.post('/submit', supportLimiter, optionalProtect, supportController.submitSupportMessage);

// Admin only routes
router.get('/all', protect, restrictTo('ADMIN'), supportController.getAllSupportMessages);
router.patch('/:id/status', protect, restrictTo('ADMIN'), supportController.updateMessageStatus);

module.exports = router;
