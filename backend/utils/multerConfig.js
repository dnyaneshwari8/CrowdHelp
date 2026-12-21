const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { isCloudinaryConfigured, uploadFileToCloudinary } = require('../config/cloudinary');

const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'application/pdf'
]);

const EXT_TO_MIMES = {
    '.jpg': ['image/jpeg', 'image/jpg'],
    '.jpeg': ['image/jpeg', 'image/jpg'],
    '.png': ['image/png'],
    '.webp': ['image/webp'],
    '.pdf': ['application/pdf']
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const localDiskStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
        const safeField = (file.fieldname || 'file').replace(/[^a-zA-Z0-9_-]/g, '');
        cb(null, `${safeField}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    }
});

const upload = multer({
    storage: localDiskStorage,
    limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 2 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const mime = (file.mimetype || '').toLowerCase();

        // Require BOTH extension and MIME type to be explicitly allowed and mutually consistent
        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
            return cb(new Error('Only JPG, JPEG, PNG, WEBP images and PDF documents are allowed.'));
        }
        const validMimesForExt = EXT_TO_MIMES[ext] || [];
        if (!validMimesForExt.includes(mime)) {
            return cb(new Error('File extension does not match its content type.'));
        }
        cb(null, true);
    }
});

/**
 * Inspect magic bytes of an uploaded file to confirm its actual format.
 */
const matchesMagicBytes = (filePath, ext) => {
    const fd = fs.openSync(filePath, 'r');
    try {
        const buffer = Buffer.alloc(12);
        const bytesRead = fs.readSync(fd, buffer, 0, 12, 0);
        if (bytesRead < 4) return false;

        if (ext === '.jpg' || ext === '.jpeg') {
            return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
        }
        if (ext === '.png') {
            return (
                buffer[0] === 0x89 &&
                buffer[1] === 0x50 &&
                buffer[2] === 0x4e &&
                buffer[3] === 0x47
            );
        }
        if (ext === '.webp') {
            return (
                bytesRead >= 12 &&
                buffer.toString('ascii', 0, 4) === 'RIFF' &&
                buffer.toString('ascii', 8, 12) === 'WEBP'
            );
        }
        if (ext === '.pdf') {
            return buffer.toString('ascii', 0, 4) === '%PDF';
        }
        return false;
    } finally {
        fs.closeSync(fd);
    }
};

const cleanupFile = (filePath) => {
    if (!filePath) return;
    try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
        // Ignore cleanup errors
    }
};

const cleanupRequestFiles = (req) => {
    if (req.file?.path) cleanupFile(req.file.path);
    if (req.files && typeof req.files === 'object') {
        Object.values(req.files).flat().forEach((f) => cleanupFile(f?.path));
    }
};

/**
 * Middleware verifying actual file magic bytes and optional allowed extensions per field.
 */
const validateUploadedFiles = (allowedExtensionsByField = null) => {
    return (req, res, next) => {
        const files = [];
        if (req.file) files.push(req.file);
        if (req.files && typeof req.files === 'object') {
            Object.values(req.files).flat().forEach((f) => {
                if (f) files.push(f);
            });
        }

        for (const file of files) {
            const ext = path.extname(file.filename || file.originalname || '').toLowerCase();
            if (allowedExtensionsByField && allowedExtensionsByField[file.fieldname]) {
                const allowedForField = allowedExtensionsByField[file.fieldname];
                if (!allowedForField.includes(ext)) {
                    cleanupRequestFiles(req);
                    return res.status(400).json({
                        status: 'fail',
                        message: `Invalid file type for ${file.fieldname}. Allowed: ${allowedForField.join(', ')}`
                    });
                }
            }

            try {
                if (!matchesMagicBytes(file.path, ext)) {
                    cleanupRequestFiles(req);
                    return res.status(400).json({
                        status: 'fail',
                        message: 'Uploaded file content does not match its declared file type.'
                    });
                }
            } catch {
                cleanupRequestFiles(req);
                return res.status(400).json({
                    status: 'fail',
                    message: 'Could not verify uploaded file content.'
                });
            }
        }
        next();
    };
};

/**
 * Wraps a Multer middleware to return consistent 400 JSON errors.
 */
const handleUpload = (multerMiddleware) => {
    return (req, res, next) => {
        multerMiddleware(req, res, (err) => {
            if (err) {
                const msg =
                    err.code === 'LIMIT_FILE_SIZE'
                        ? 'File is too large. Maximum allowed size is 5MB.'
                        : err.message || 'Error uploading file.';
                return res.status(400).json({ status: 'fail', message: msg });
            }
            next();
        });
    };
};

/**
 * Resolves a stored file into a public URL:
 * - Uploads to Cloudinary (and removes temp file) when configured.
 * - Otherwise returns a safe relative URL (`/uploads/<filename>`).
 */
const resolveUploadedFileUrl = async (file, folder = 'crowdhelp_campaigns') => {
    if (!file) return null;

    if (isCloudinaryConfigured) {
        const ext = path.extname(file.filename || '').toLowerCase();
        const isPdf = ext === '.pdf';
        const remoteUrl = await uploadFileToCloudinary(file.path, {
            folder,
            resource_type: isPdf ? 'raw' : 'image',
            transformation: isPdf ? undefined : [{ width: 1200, height: 800, crop: 'limit' }]
        });
        if (remoteUrl) return remoteUrl;
    }

    return `/uploads/${file.filename}`;
};

upload.validateUploadedFiles = validateUploadedFiles;
upload.handleUpload = handleUpload;
upload.resolveUploadedFileUrl = resolveUploadedFileUrl;
upload.cleanupRequestFiles = cleanupRequestFiles;
upload.cleanupFile = cleanupFile;

module.exports = upload;
