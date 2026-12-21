const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../utils/multerConfig');

router.use(protect);

router.get('/profile', userController.getProfile);
router.patch(
    '/profile',
    upload.handleUpload(upload.single('profileImage')),
    upload.validateUploadedFiles({ profileImage: ['.jpg', '.jpeg', '.png', '.webp'] }),
    userController.updateProfile
);

// Kept for backward compatibility; delegates to the unified NGOApplication workflow
router.post(
    '/apply-ngo',
    upload.handleUpload(upload.single('organizationLogo')),
    upload.validateUploadedFiles({ organizationLogo: ['.jpg', '.jpeg', '.png', '.webp'] }),
    userController.applyNGO
);

router.post('/favorites/toggle', userController.toggleFavorite);
router.get('/certificates', userController.getCertificates);

module.exports = router;
