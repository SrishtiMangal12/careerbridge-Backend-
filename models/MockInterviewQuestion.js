const mongoose = require('mongoose');

const mockInterviewQuestionSchema = new mongoose.Schema({
  category: { type: String, enum: ['hr', 'technical', 'project', 'fresher'], required: true },
  question: { type: String, required: true, trim: true, maxlength: 1200 },
  answerPoints: [{ type: String, required: true, maxlength: 500 }],
  tips: [{ type: String, required: true, maxlength: 400 }],
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

mockInterviewQuestionSchema.index({ category: 1, question: 1 });

module.exports = mongoose.model('MockInterviewQuestion', mockInterviewQuestionSchema);
