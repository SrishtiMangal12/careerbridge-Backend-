const mongoose = require('mongoose');

const driveSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    season: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '', maxlength: 4000 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['upcoming', 'active', 'completed'], default: 'upcoming' },
    opportunities: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Opportunity' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PlacementDrive', driveSchema);
