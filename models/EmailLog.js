const mongoose = require('mongoose');

const emailLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    opportunity: { type: mongoose.Schema.Types.ObjectId, ref: 'Opportunity' },
    type: { type: String, required: true },
    status: { type: String, enum: ['sent', 'failed', 'skipped'], default: 'skipped' },
    error: { type: String, default: '' },
    subject: { type: String, default: '' },
  },
  { timestamps: true }
);

emailLogSchema.index(
  { user: 1, opportunity: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: { type: { $in: ['new_opportunity', 'deadline_reminder'] } },
  }
);

module.exports = mongoose.model('EmailLog', emailLogSchema);
