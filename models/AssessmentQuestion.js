const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    options: {
      type: [String],
      required: true,
      validate: [(value) => value.length === 4, 'A question needs four options'],
    },
    correctIndex: { type: Number, required: true, min: 0, max: 3 },
    explanation: { type: String, trim: true, default: '', maxlength: 2000 },
    category: { type: String, enum: ['aptitude', 'verbal', 'technical'], required: true },
    topic: { type: String, trim: true, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    marks: { type: Number, default: 1, min: 1, max: 10 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

questionSchema.index({ category: 1, topic: 1, difficulty: 1, isActive: 1 });

module.exports = mongoose.model('AssessmentQuestion', questionSchema);
