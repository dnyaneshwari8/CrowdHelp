const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { isCloudinaryConfigured, uploadFileToCloudinary } = require('../config/cloudinary');
const {
    registerFonts,
    useRegularFont,
    useBoldFont,
    formatINR
} = require('./pdfFontHelper');

const certificatesDir = path.join(__dirname, '../certificates');

/**
 * Generate a Donation Certificate PDF. Uploads to Cloudinary when configured, otherwise saves locally.
 * Cleans up partial files on error.
 * @param {Object} donation - The donation document
 * @param {Object} campaign - The campaign document
 * @returns {Promise<string>} - Remote Cloudinary URL or local file path
 */
const generateCertificate = async (donation, campaign = null) => {
    if (!fs.existsSync(certificatesDir)) {
        fs.mkdirSync(certificatesDir, { recursive: true });
    }

    const fileName = `certificate_${donation._id}.pdf`;
    const filePath = path.join(certificatesDir, fileName);

    await new Promise((resolve, reject) => {
        let stream;
        try {
            const doc = new PDFDocument({
                layout: 'landscape',
                size: 'A4',
                margin: 50
            });
            registerFonts(doc);

            stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            // Decorative double border
            doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40).lineWidth(5).stroke('#4285f4');
            doc.rect(32, 32, doc.page.width - 64, doc.page.height - 64).lineWidth(1.5).stroke('#8ab4f8');

            // Header
            doc.moveDown(0.5);
            useBoldFont(doc);
            doc.fontSize(34).fillColor('#1a73e8').text('CERTIFICATE OF APPRECIATION', { align: 'center', underline: true });
            doc.moveDown(1.2);

            // Body
            useRegularFont(doc);
            doc.fontSize(18).fillColor('#444444').text('This certificate is proudly presented to', { align: 'center' });
            doc.moveDown(0.6);

            useBoldFont(doc);
            doc.fontSize(32).fillColor('#111111').text(donation.donorName || 'Valued Donor', { align: 'center' });
            doc.moveDown(0.6);

            useRegularFont(doc);
            doc.fontSize(18).fillColor('#333333').text(
                `for their generous contribution of ${formatINR(donation.amount)}`,
                { align: 'center' }
            );
            doc.moveDown(0.4);

            doc.fontSize(15).fillColor('#555555').text('towards the campaign:', { align: 'center' });
            doc.moveDown(0.3);

            useBoldFont(doc);
            doc.fontSize(20).fillColor('#1a73e8').text(campaign?.title || 'General Fund', {
                align: 'center',
                width: doc.page.width - 140
            });

            // Footer metadata
            useRegularFont(doc);
            doc.fontSize(12).fillColor('#555555');
            doc.text(`Certificate ID: ${donation._id}`, 80, 465);
            doc.text(`Date: ${new Date(donation.createdAt || Date.now()).toLocaleDateString('en-IN')}`, 80, 485);

            doc.moveTo(560, 470).lineTo(750, 470).lineWidth(1).strokeColor('#444444').stroke();
            doc.text('Authorized Signature - CrowdHelp', 560, 478, { width: 190, align: 'center' });

            doc.fontSize(11).fillColor('#888888').text(
                'Thank you for making a meaningful difference!',
                50,
                525,
                { width: doc.page.width - 100, align: 'center' }
            );

            doc.end();

            stream.on('finish', resolve);
            stream.on('error', reject);
        } catch (err) {
            if (stream) stream.destroy();
            if (fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch { /* ignore */ }
            }
            reject(err);
        }
    });

    if (isCloudinaryConfigured) {
        const remoteUrl = await uploadFileToCloudinary(filePath, {
            folder: 'crowdhelp_certificates',
            public_id: `certificate_${donation._id}`,
            resource_type: 'raw'
        });
        if (remoteUrl) return remoteUrl;
    }

    return filePath;
};

module.exports = { generateCertificate, certificatesDir };
