const express = require('express');
const router = express.Router();
const ngoController = require('../controllers/ngoController');
const { protect, requireApprovedNGO } = require('../middleware/authMiddleware');
const upload = require('../utils/multerConfig');

router.use(protect);
router.use(requireApprovedNGO);

router.get('/dashboard', ngoController.getDashboardStats);
router.get('/analytics', ngoController.getNGOAnalytics);
router.get('/my-campaigns', ngoController.getMyCampaigns);
router.get('/donations', ngoController.getDonationsReceived);
router.get('/documents', ngoController.getNGODocuments);
router.patch(
    '/profile',
    upload.handleUpload(upload.single('organizationLogo')),
    upload.validateUploadedFiles({ organizationLogo: ['.jpg', '.jpeg', '.png', '.webp'] }),
    ngoController.updateNGOProfile
);

module.exports = router;
