import { API_ORIGIN } from '../services/api';

export const getImageUrl = (path) => {
    const placeholder = 'https://placehold.co/600x400/1a1a1a/ffffff?text=CrowdHelp';

    if (!path || typeof path !== 'string') return placeholder;

    const trimmed = path.trim();
    if (!trimmed) return placeholder;

    // Legacy broken Cloudinary account placeholder
    if (trimmed.includes('res.cloudinary.com/dnt')) {
        return placeholder;
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }

    // Normalize legacy local paths saved as full OS paths (e.g. C:\...\uploads\file.png)
    const uploadsIdx = trimmed.replace(/\\/g, '/').lastIndexOf('/uploads/');
    if (uploadsIdx !== -1) {
        const relativePath = trimmed.replace(/\\/g, '/').slice(uploadsIdx);
        return `${API_ORIGIN}${relativePath}`;
    }

    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${API_ORIGIN}${normalized}`;
};
