const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// 1. Load environment variables at the VERY TOP
dotenv.config();

// 2. Import other modules AFTER dotenv.config()
const connectDB = require('./config/db');
const { getJwtSecret } = require('./config/jwt');
const { seedDatabase } = require('./utils/seedData');
const { apiLimiter } = require('./middleware/rateLimitMiddleware');
const donationRoutes = require('./routes/donationRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const campaignRoutes = require('./routes/campaignRoutes');
const userRoutes = require('./routes/userRoutes');
const ngoRoutes = require('./routes/ngoRoutes');
const ngoApplicationRoutes = require('./routes/ngoApplicationRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const supportRoutes = require('./routes/supportRoutes');
const errorMiddleware = require('./middleware/errorMiddleware');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Trust first proxy in production (required for secure cookies & rate limiting behind Render/Nginx/etc.)
if (isProduction) {
    app.set('trust proxy', 1);
}

// Validate JWT secret early (fails fast in production if missing or too weak)
getJwtSecret();

// Ensure required directories exist
const uploadDir = path.join(__dirname, 'uploads');
const receiptsDir = path.join(__dirname, 'receipts');
const certificatesDir = path.join(__dirname, 'certificates');

[uploadDir, receiptsDir, certificatesDir].forEach((dir) => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

// 3. Security Headers
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
);

// 4. Restricted CORS Configuration
const envOrigins = (process.env.CORS_ORIGINS || process.env.CLIENT_URL || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const defaultDevOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
];

const allowedOrigins = new Set(
    isProduction ? envOrigins : [...defaultDevOrigins, ...envOrigins, 'https://donation-ppur.vercel.app']
);

const corsOptions = {
    origin: function (origin, callback) {
        // Allow server-to-server requests / curl with no Origin header
        if (!origin) return callback(null, true);

        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalizedOrigin)) {
            return callback(null, true);
        }

        const corsErr = new Error('CORS policy: This origin is not allowed.');
        corsErr.statusCode = 403;
        return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));

// 5. Body & Cookie Parsing
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());

// 6. Serve uploaded images securely (disable directory listing & prevent MIME sniffing)
app.use(
    '/uploads',
    (req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Block direct unauthenticated serving of PDF certificates if stored in /uploads
        if (req.path.toLowerCase().endsWith('.pdf')) {
            res.setHeader('Content-Disposition', 'attachment');
        }
        next();
    },
    express.static(uploadDir, {
        dotfiles: 'deny',
        index: false
    })
);

// 7. Request Logger Middleware
app.use((req, res, next) => {
    if (!isProduction) {
        console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl}`);
    }
    next();
});

// 8. Global API Rate Limiter
app.use('/api', apiLimiter);

// 9. API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ngo', ngoRoutes);
app.use('/api/ngo-applications', ngoApplicationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
app.use('/api', donationRoutes);

// Health / Root Route (no credentials or internal secrets exposed)
app.get('/', (req, res) => {
    res.json({
        name: 'CrowdHelp 2.0 API',
        status: 'online',
        environment: isProduction ? 'production' : 'development'
    });
});

// 404 handler for unknown API routes (Express 5 compatible)
app.use('/api', (req, res) => {
    res.status(404).json({
        success: false,
        status: 'fail',
        message: `API endpoint not found: ${req.method} ${req.originalUrl}`
    });
});

// Global Error Handler
app.use(errorMiddleware);

// 10. Connect to Database, optionally seed dev data, and start server
const startServer = async () => {
    try {
        await connectDB();

        const shouldSeed =
            process.env.SEED_DEMO_DATA === 'true' ||
            (!isProduction && process.env.SEED_DEMO_DATA !== 'false');

        if (shouldSeed) {
            await seedDatabase();
        }

        const PORT = process.env.PORT || 5000;
        app.listen(PORT, () => {
            console.log(`CrowdHelp 2.0 Backend running on port ${PORT} (${isProduction ? 'production' : 'development'})`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

if (require.main === module) {
    startServer();
}

module.exports = app;
