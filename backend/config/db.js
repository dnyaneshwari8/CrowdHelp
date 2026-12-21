const mongoose = require('mongoose');

let mongoServerInstance = null;

const connectDB = async () => {
    mongoose.set('strictQuery', true);

    const isProduction = process.env.NODE_ENV === 'production';
    const uri = process.env.MONGODB_URI || (isProduction ? '' : 'mongodb://127.0.0.1:27017/crowdhelp');

    if (!uri) {
        console.error('--- CRITICAL: MONGODB_URI is required in production ---');
        process.exit(1);
    }

    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
        console.log('MongoDB Connected Successfully to:', mongoose.connection.host);
        return;
    } catch (error) {
        if (isProduction) {
            console.error('--- CRITICAL MONGODB CONNECTION ERROR ---');
            console.error('Error:', error.message);
            process.exit(1);
        }
        console.warn(`\n[Database Warning] Could not connect to MongoDB (${error.message}).`);
        console.log('Initiating embedded MongoMemoryServer fallback for local development...');
    }

    try {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        mongoServerInstance = await MongoMemoryServer.create({
            instance: {
                dbName: 'crowdhelp'
            }
        });
        const memoryUri = mongoServerInstance.getUri();
        await mongoose.connect(memoryUri);
        console.log('Connected to Embedded MongoMemoryServer (dev only).');
    } catch (fallbackError) {
        console.error('--- CRITICAL MONGODB CONNECTION ERROR ---');
        console.error('Error:', fallbackError.message);
        process.exit(1);
    }
};

module.exports = connectDB;
