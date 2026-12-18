const mongoose = require('mongoose');

const mockInterviewProgressSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'MockInterviewQuestion', required: true },
  completedAt: { type: Date, default: Date.now },
}, { timestamps: true });

mockInterviewProgressSchema.index({ student: 1, question: 1 }, { unique: true });

module.exports = mongoose.model('MockInterviewProgress', mockInterviewProgressSchema);
