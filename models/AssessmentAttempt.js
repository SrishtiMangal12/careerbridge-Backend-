const mongoose = require('mongoose');

const snapshotSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    text: { type: String, required: true },
    options: [{ type: String, required: true }],
    marks: { type: Number, default: 1 },
    topic: { type: String, default: '' },
    correctIndex: { type: Number, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    selectedIndex: { type: Number, min: 0, max: 3, default: null },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assessment', required: true },
    round: { type: String, required: true },
    attemptNumber: { type: Number, required: true },
    status: { type: String, enum: ['in_progress', 'submitted', 'expired'], default: 'in_progress' },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date },
    timeTakenSeconds: { type: Number, min: 0, default: 0 },
    questionsSnapshot: [snapshotSchema],
    answers: [answerSchema],
    totalQuestions: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    incorrectCount: { type: Number, default: 0 },
    unansweredCount: { type: Number, default: 0 },
    marksObtained: { type: Number, default: 0 },
    totalMarks: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    passed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

attemptSchema.index({ student: 1, assessment: 1, round: 1, attemptNumber: 1 }, { unique: true });
attemptSchema.index({ student: 1, assessment: 1, round: 1, status: 1 });

module.exports = mongoose.model('AssessmentAttempt', attemptSchema);
