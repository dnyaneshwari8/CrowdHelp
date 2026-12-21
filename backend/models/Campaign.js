const mongoose = require('mongoose');

const campaignSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Please provide a campaign title'],
        trim: true
    },
    description: {
        type: String,
        required: [true, 'Please provide a campaign description']
    },
    image: {
        type: String,
        required: [true, 'Please provide a campaign image']
    },
    category: {
        type: String,
        required: [true, 'Please provide a category'],
        enum: ['Education', 'Health', 'Environment', 'Animal Welfare', 'Disaster Relief', 'Other']
    },
    goalAmount: {
        type: Number,
        required: [true, 'Please provide a goal amount'],
        min: [1, 'Goal amount must be greater than zero']
    },
    currentAmount: {
        type: Number,
        default: 0,
        min: [0, 'Current amount cannot be negative']
    },
    status: {
        type: String,
        enum: ['PENDING', 'APPROVED', 'REJECTED', 'COMPLETED', 'PAUSED'],
        default: 'PENDING'
    },
    startDate: {
        type: Date,
        required: [true, 'Please provide a start date']
    },
    endDate: {
        type: Date,
        required: [true, 'Please provide an end date']
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    createdByRole: {
        type: String,
        enum: ['NGO', 'ADMIN'],
        required: true
    },
    ngoId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false // Only required if createdByRole is NGO
    }
}, { timestamps: true });

// Optimize frequent dashboard and search queries
campaignSchema.index({ status: 1 });
campaignSchema.index({ category: 1, status: 1 });
campaignSchema.index({ createdBy: 1, status: 1 });
campaignSchema.index({ createdAt: -1 });
campaignSchema.index({ title: 'text', description: 'text' }); // Enable text search

module.exports = mongoose.model('Campaign', campaignSchema);
