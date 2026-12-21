const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { isCloudinaryConfigured, uploadFileToCloudinary } = require('../config/cloudinary');
const {
    registerFonts,
    useRegularFont,
    useBoldFont,
    useItalicFont,
    formatINR
} = require('./pdfFontHelper');

const receiptsDir = path.join(__dirname, '../receipts');

/**
 * Generate a PDF receipt. Uploads to Cloudinary when configured, otherwise saves locally.
 * Cleans up partial files on error.
 * @param {Object} donation - The donation document
 * @param {Object} [campaign] - Optional campaign document
 * @returns {Promise<string>} - Remote Cloudinary URL or local file path
 */
const generateReceipt = async (donation, campaign = null) => {
    if (!fs.existsSync(receiptsDir)) {
        fs.mkdirSync(receiptsDir, { recursive: true });
    }

    const fileName = `receipt_${donation._id}.pdf`;
    const filePath = path.join(receiptsDir, fileName);

    await new Promise((resolve, reject) => {
        let stream;
        try {
            const doc = new PDFDocument({ margin: 50, size: 'A4' });
            registerFonts(doc);

            stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            // Header Banner
            useBoldFont(doc);
            doc.fontSize(26).fillColor('#1a73e8').text('CrowdHelp', { align: 'center' });
            doc.fontSize(18).fillColor('#222222').text('Official Donation Receipt', { align: 'center' });
            doc.moveDown(0.5);
            useRegularFont(doc);
            doc.fontSize(11).fillColor('#555555').text('Thank you for your generous contribution!', { align: 'center' });
            doc.moveDown(1.5);

            // Horizontal divider
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).strokeColor('#dddddd').lineWidth(1).stroke();
            doc.moveDown(1.5);

            // Receipt Info
            doc.fontSize(12).fillColor('#222222');
            useBoldFont(doc);
            doc.text('Receipt ID: ', { continued: true });
            useRegularFont(doc);
            doc.text(String(donation._id));

            useBoldFont(doc);
            doc.text('Date: ', { continued: true });
            useRegularFont(doc);
            doc.text(new Date(donation.createdAt || Date.now()).toLocaleDateString('en-IN'));

            if (campaign?.title) {
                useBoldFont(doc);
                doc.text('Campaign: ', { continued: true });
                useRegularFont(doc);
                doc.text(campaign.title);
            }
            doc.moveDown(1.5);

            // Donor Details
            useBoldFont(doc);
            doc.fontSize(14).fillColor('#1a73e8').text('Donor Details', { underline: true });
            doc.moveDown(0.4);
            useRegularFont(doc);
            doc.fontSize(12).fillColor('#222222');
            doc.text(`Name: ${donation.donorName}`);
            doc.text(`Email: ${donation.donorEmail}`);
            if (donation.isAnonymous) {
                doc.fontSize(10).fillColor('#666666').text('(Displayed anonymously on public donor wall)');
            }
            doc.moveDown(1.5);

            // Payment Details
            useBoldFont(doc);
            doc.fontSize(14).fillColor('#1a73e8').text('Payment Details', { underline: true });
            doc.moveDown(0.4);
            useRegularFont(doc);
            doc.fontSize(12).fillColor('#222222');
            doc.text(`Amount: ${formatINR(donation.amount)}`);
            doc.text(`Payment ID: ${donation.razorpay_payment_id || 'N/A'}`);
            doc.text(`Order ID: ${donation.razorpay_order_id || 'N/A'}`);
            doc.text(`Status: ${String(donation.status || 'completed').toUpperCase()}`);

            doc.moveDown(3);
            useItalicFont(doc);
            doc.fontSize(10).fillColor('#777777').text(
                'This is a computer-generated receipt issued by CrowdHelp.',
                { align: 'center' }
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
            folder: 'crowdhelp_receipts',
            public_id: `receipt_${donation._id}`,
            resource_type: 'raw'
        });
        if (remoteUrl) return remoteUrl;
    }

    return filePath;
};

module.exports = { generateReceipt, receiptsDir };
