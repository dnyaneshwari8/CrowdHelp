const fs = require('fs');

const REGULAR_FONT_CANDIDATES = [
    'C:\\Windows\\Fonts\\segoeui.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/Library/Fonts/Arial Unicode.ttf'
];

const BOLD_FONT_CANDIDATES = [
    'C:\\Windows\\Fonts\\segoeuib.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
];

const findFirstExisting = (candidates) => candidates.find((p) => fs.existsSync(p)) || null;

const unicodeRegularPath = findFirstExisting(REGULAR_FONT_CANDIDATES);
const unicodeBoldPath = findFirstExisting(BOLD_FONT_CANDIDATES);

const hasUnicodeFont = !!unicodeRegularPath;

/**
 * Registers and applies Unicode-compatible font (supporting ₹ U+20B9) when available.
 */
const registerFonts = (doc) => {
    if (unicodeRegularPath) {
        doc.registerFont('CrowdHelpRegular', unicodeRegularPath);
    }
    if (unicodeBoldPath) {
        doc.registerFont('CrowdHelpBold', unicodeBoldPath);
    }
};

const useRegularFont = (doc) => {
    doc.font(unicodeRegularPath ? 'CrowdHelpRegular' : 'Helvetica');
};

const useBoldFont = (doc) => {
    doc.font(unicodeBoldPath ? 'CrowdHelpBold' : 'Helvetica-Bold');
};

const useItalicFont = (doc) => {
    doc.font('Helvetica-Oblique');
};

const formatINR = (amount) => {
    const formatted = Number(amount || 0).toLocaleString('en-IN');
    return hasUnicodeFont ? `₹${formatted}` : `INR ${formatted}`;
};

module.exports = {
    hasUnicodeFont,
    registerFonts,
    useRegularFont,
    useBoldFont,
    useItalicFont,
    formatINR
};
