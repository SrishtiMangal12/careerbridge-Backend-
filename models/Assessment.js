const mongoose = require('mongoose');

const roundSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: ['aptitude', 'verbal', 'technical'], required: true },
    questionCount: { type: Number, required: true, min: 1, max: 50 },
    durationMinutes: { type: Number, required: true, min: 1, max: 180 },
    passingPercentage: { type: Number, required: true, min: 1, max: 100 },
    questionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AssessmentQuestion' }],
  },
  { _id: false }
);

const assessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, default: '', maxlength: 4000 },
    targetRoles: [{ type: String, trim: true }],
    targetSkills: [{ type: String, trim: true }],
    rounds: { type: [roundSchema], validate: [(value) => value.length > 0, 'At least one round is required'] },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard', 'mixed'], default: 'mixed' },
    retakeLimit: { type: Number, default: 3, min: 1, max: 10 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Assessment', assessmentSchema);
