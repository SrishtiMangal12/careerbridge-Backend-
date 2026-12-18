const AssessmentQuestion = require('../models/AssessmentQuestion');
const MockInterviewQuestion = require('../models/MockInterviewQuestion');

function assertUniqueContent(rows, label) {
  const texts = rows.map((row) => row.text || row.question);
  if (new Set(texts).size !== texts.length) throw new Error(`${label} contains duplicate prompts.`);
}

async function seedLearningContent(questionRowsByCategory, interviewQuestions) {
  const questionRows = Object.entries(questionRowsByCategory).flatMap(([category, rows]) =>
    rows.map((row) => ({ ...row, category }))
  );
  assertUniqueContent(questionRows, 'Assessment question bank');
  assertUniqueContent(interviewQuestions, 'Mock interview bank');

  const questionTexts = questionRows.map((row) => row.text);
  const existingQuestionDocs = await AssessmentQuestion.find({ text: { $in: questionTexts } }).select('text');
  const existingQuestionTexts = new Set(existingQuestionDocs.map((row) => row.text));
  await AssessmentQuestion.bulkWrite(questionRows.map((row) => ({
    updateOne: {
      filter: { text: row.text },
      update: { $setOnInsert: row },
      upsert: true,
    },
  })));

  const interviewTexts = interviewQuestions.map((row) => row.question);
  const existingInterviewDocs = await MockInterviewQuestion.find({ question: { $in: interviewTexts } }).select('question');
  const existingInterviewTexts = new Set(existingInterviewDocs.map((row) => row.question));
  await MockInterviewQuestion.bulkWrite(interviewQuestions.map((row) => ({
    updateOne: {
      filter: { question: row.question },
      update: { $setOnInsert: row },
      upsert: true,
    },
  })));

  const questionDocs = await AssessmentQuestion.find({ text: { $in: questionTexts } }).select('_id text category');
  const questionIds = { aptitude: [], verbal: [], technical: [] };
  for (const question of questionDocs) questionIds[question.category]?.push(question._id);
  const interviewCount = await MockInterviewQuestion.countDocuments({ question: { $in: interviewTexts } });

  return {
    questionIds,
    questions: {
      inserted: questionRows.length - existingQuestionTexts.size,
      totalSeeded: questionDocs.length,
      byCategory: Object.fromEntries(Object.entries(questionIds).map(([category, ids]) => [category, ids.length])),
    },
    interviews: {
      inserted: interviewQuestions.length - existingInterviewTexts.size,
      totalSeeded: interviewCount,
    },
  };
}

module.exports = { seedLearningContent };
