const dotenv = require('dotenv');
const User = require('../models/User');

dotenv.config();

const DEMO_USERS = [
    {
        name: 'Platform Admin',
        email: 'admin@crowdhelp.com',
        phone: '9999999999',
        password: 'adminpassword',
        role: 'ADMIN',
        isVerified: true
    },
    {
        name: 'Care India NGO',
        email: 'ngo@careindia.org',
        phone: '8888888888',
        password: 'ngopassword',
        role: 'NGO',
        ngoStatus: 'APPROVED',
        organizationName: 'Care India Foundation',
        organizationDescription: 'Empowering underprivileged communities through education, healthcare, and sustainable development.',
        organizationEmail: 'ngo@careindia.org',
        organizationPhone: '8888888888',
        registrationNumber: 'NGO-IND-2024-8849',
        website: 'https://careindia.org',
        isVerified: true
    },
    {
        name: 'Demo Donor',
        email: 'user@crowdhelp.com',
        phone: '7777777777',
        password: 'userpassword',
        role: 'USER',
        isVerified: true
    }
];

/**
 * Ensures the 3 default demo accounts (Admin, NGO, User) exist in MongoDB.
 * Safe to run repeatedly: skips accounts that already exist by email or phone.
 */
const seedDemoUsers = async () => {
    try {
        for (const account of DEMO_USERS) {
            const existing = await User.findOne({
                $or: [{ email: account.email }, { phone: account.phone }]
            });
            if (!existing) {
                await User.create(account);
                console.log(`[Seed] Created ${account.role} demo account: ${account.email}`);
            }
        }
    } catch (error) {
        console.error('[Seed Warning] Could not seed demo users:', error.message);
    }
};

// Allow running directly: node utils/seedDemoUsers.js
if (require.main === module) {
    const connectDB = require('../config/db');
    const mongoose = require('mongoose');
    connectDB()
        .then(() => seedDemoUsers())
        .then(() => mongoose.disconnect())
        .then(() => {
            console.log('Demo users ready.');
            process.exit(0);
        })
        .catch((err) => {
            console.error(err);
            process.exit(1);
        });
}

module.exports = { seedDemoUsers, DEMO_USERS };
