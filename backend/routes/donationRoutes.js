const express = require('express');
const router = express.Router();
const donationController = require('../controllers/donationController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Create a Razorpay order (Protected)
router.post('/create-order', protect, donationController.createOrder);

// Verify Razorpay payment signature (Protected & Idempotent)
router.post('/verify-payment', protect, donationController.verifyPayment);

// Public leaderboard and donor wall (no emails or anonymous donor leaks)
router.get('/leaderboard', donationController.getLeaderboard);
router.get('/donor-wall', donationController.getDonorWall);

// All successful donations (Admin only)
router.get('/donations', protect, restrictTo('ADMIN'), donationController.getDonations);

// Current user's donations (Protected)
router.get('/my-donations', protect, donationController.getMyDonations);

// Download receipt and certificate PDFs (Protected: owner or Admin only)
router.get('/download-receipt/:id', protect, donationController.downloadReceipt);
router.get('/download-certificate/:id', protect, donationController.downloadCertificate);

module.exports = router;
