const express = require('express');
const router = express.Router();
const campaignController = require('../controllers/campaignController');
const { protect, optionalProtect, restrictTo } = require('../middleware/authMiddleware');
const upload = require('../utils/multerConfig');

const requireApprovedIfNGO = (req, res, next) => {
    if (req.user.role === 'NGO' && req.user.ngoStatus !== 'APPROVED') {
        return res.status(403).json({
            status: 'fail',
            message: 'Only approved NGOs can create or manage campaigns.'
        });
    }
    next();
};

const imageUpload = [
    upload.handleUpload(upload.single('image')),
    upload.validateUploadedFiles({ image: ['.jpg', '.jpeg', '.png', '.webp'] })
];

// Public routes
router.get('/', campaignController.getAllCampaigns);
router.get('/:id/donors', campaignController.getCampaignRecentDonors);
router.get('/:id', optionalProtect, campaignController.getCampaignById);

// Admin or Approved NGO can create and update campaigns (ownership enforced in controller)
router.post('/', protect, restrictTo('ADMIN', 'NGO'), requireApprovedIfNGO, ...imageUpload, campaignController.createCampaign);
router.patch('/:id', protect, restrictTo('ADMIN', 'NGO'), requireApprovedIfNGO, ...imageUpload, campaignController.updateCampaign);
router.delete('/:id', protect, restrictTo('ADMIN'), campaignController.deleteCampaign);

module.exports = router;
