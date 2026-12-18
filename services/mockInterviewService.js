const MockInterviewQuestion = require('../models/MockInterviewQuestion');
const MockInterviewProgress = require('../models/MockInterviewProgress');
const { AppError } = require('../utils/errors');

async function listForStudent(studentId) {
  const [questions, progress] = await Promise.all([
    MockInterviewQuestion.find({ isActive: true }).sort({ category: 1, createdAt: 1 }),
    MockInterviewProgress.find({ student: studentId }).select('question completedAt'),
  ]);
  const completed = new Map(progress.map((entry) => [String(entry.question), entry.completedAt]));
  const items = questions.map((question) => ({
    ...question.toObject(),
    completed: completed.has(String(question._id)),
    completedAt: completed.get(String(question._id)) || null,
  }));
  return {
    items,
    total: items.length,
    completedCount: items.filter((item) => item.completed).length,
  };
}

async function setCompleted(studentId, questionId, isCompleted) {
  const question = await MockInterviewQuestion.findOne({ _id: questionId, isActive: true }).select('_id');
  if (!question) throw new AppError('Interview question not found.', 404);
  if (isCompleted) {
    const progress = await MockInterviewProgress.findOneAndUpdate(
      { student: studentId, question: questionId },
      { $setOnInsert: { student: studentId, question: questionId, completedAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return { questionId, completed: true, completedAt: progress.completedAt };
  }
  await MockInterviewProgress.deleteOne({ student: studentId, question: questionId });
  return { questionId, completed: false, completedAt: null };
}

module.exports = { listForStudent, setCompleted };
