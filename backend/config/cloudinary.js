const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

const isCloudinaryConfigured = !!(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (isCloudinaryConfigured) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
    });
    console.log('--- CLOUDINARY CONFIG LOADED (Remote Storage Active) ---');
} else {
    console.log('--- CLOUDINARY NOT CONFIGURED: Falling back to Local Disk Storage ---');
}

/**
 * Uploads a local file to Cloudinary when configured, removing the local temp file afterwards.
 * Returns null if Cloudinary is not configured.
 */
const uploadFileToCloudinary = async (localFilePath, options = {}) => {
    if (!isCloudinaryConfigured) return null;

    try {
        const result = await cloudinary.uploader.upload(localFilePath, {
            folder: options.folder || 'crowdhelp_uploads',
            resource_type: options.resource_type || 'auto',
            public_id: options.public_id,
            transformation: options.transformation
        });
        return result.secure_url;
    } finally {
        // Always clean up temporary local file after upload attempt when remote storage is active
        if (localFilePath && fs.existsSync(localFilePath)) {
            try {
                fs.unlinkSync(localFilePath);
            } catch {
                // Non-fatal cleanup warning
            }
        }
    }
};

module.exports = {
    cloudinary,
    isCloudinaryConfigured,
    uploadFileToCloudinary
};
