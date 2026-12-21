const nodemailer = require('nodemailer');
const dotenv = require('dotenv');
dotenv.config();

/**
 * Send an email or simulate sending in non-production when SMTP credentials are not configured.
 */
const sendConfirmationEmail = async (donation, pdfPath, customMessage, subject) => {
    const targetEmail = donation?.donorEmail || donation?.email;
    const targetName = donation?.donorName || donation?.name || 'User';
    const emailSubject = subject || (customMessage ? 'CrowdHelp Notification' : 'Donation Successful - Receipt Attached');
    const emailBody =
        customMessage ||
        `Dear ${targetName},\n\nThank you for your donation of INR ${donation?.amount || ''}. Please find your receipt attached to this email.\n\nPayment ID: ${donation?.razorpay_payment_id || 'N/A'}\n\nBest Regards,\nCrowdHelp Team`;

    if (!targetEmail) {
        return { success: false, error: 'No recipient email provided' };
    }

    // If SMTP is not configured, simulate only in non-production
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        if (process.env.NODE_ENV === 'production') {
            console.warn('[Email Service] SMTP credentials not configured in production; email skipped.');
            return { simulated: false, success: false, error: 'SMTP not configured' };
        }
        console.log('\n[Email Service - Simulated Dev Email]');
        console.log(` To: ${targetEmail} (${targetName})`);
        console.log(` Subject: ${emailSubject}`);
        console.log(` Message: ${emailBody}`);
        if (pdfPath) console.log(` Attachment: ${pdfPath}`);
        console.log('------------------------------------\n');
        return { simulated: true, success: true };
    }

    try {
        const transporter = nodemailer.createTransport({
            service: process.env.EMAIL_SERVICE || 'gmail',
            host: process.env.EMAIL_HOST || undefined,
            port: process.env.EMAIL_PORT ? Number(process.env.EMAIL_PORT) : undefined,
            secure: process.env.EMAIL_SECURE === 'true',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });

        const attachments = [];
        if (pdfPath) {
            if (typeof pdfPath === 'string' && (pdfPath.startsWith('http://') || pdfPath.startsWith('https://'))) {
                attachments.push({
                    filename: `Receipt_${donation._id || Date.now()}.pdf`,
                    path: pdfPath
                });
            } else {
                const fs = require('fs');
                if (fs.existsSync(pdfPath)) {
                    attachments.push({
                        filename: `Receipt_${donation._id || Date.now()}.pdf`,
                        path: pdfPath
                    });
                }
            }
        }

        const mailOptions = {
            from: `"CrowdHelp" <${process.env.EMAIL_USER}>`,
            to: targetEmail,
            subject: emailSubject,
            text: emailBody,
            attachments
        };

        await transporter.sendMail(mailOptions);
        return { success: true };
    } catch (error) {
        console.warn(`[Email Sender Warning] Could not send via SMTP: ${error.message}`);
        return { success: false, error: error.message };
    }
};

module.exports = { sendConfirmationEmail };
