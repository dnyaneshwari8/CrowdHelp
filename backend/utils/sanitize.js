const mongoose = require('mongoose');

/**
 * Escape special regex characters to prevent ReDoS / regex injection in MongoDB $regex queries.
 */
const escapeRegex = (value) => {
    if (typeof value !== 'string') return '';
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Validate MongoDB ObjectId safely.
 */
const isValidObjectId = (id) => {
    return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
};

/**
 * Neutralize spreadsheet formula injection in CSV exports.
 */
const escapeCsvCell = (value) => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
        return `'${str}`;
    }
    return str;
};

/**
 * Ensure external URLs use safe http/https protocols only.
 */
const sanitizeUrl = (value) => {
    if (!value || typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch {
        return '';
    }
    return '';
};

module.exports = {
    escapeRegex,
    isValidObjectId,
    escapeCsvCell,
    sanitizeUrl
};
