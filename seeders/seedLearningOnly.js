require('dotenv').config();

const mongoose = require('mongoose');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const Assessment = require('../models/Assessment');
const { questionBank } = require('./assessmentQuestionBank');
const { interviewQuestions } = require('./mockInterviewQuestionBank');
const { seedLearningContent } = require('./seedLearningContent');
const { createDefaultRounds } = require('../utils/assessmentDefaults');

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed data is disabled in production.');
  await connectDatabase();
  const seededContent = await seedLearningContent(questionBank, interviewQuestions);
  const rounds = createDefaultRounds(seededContent.questionIds);
  const assessment = await Assessment.findOneAndUpdate(
    { title: 'Career Bridge Readiness Assessment' },
    {
      $setOnInsert: {
        title: 'Career Bridge Readiness Assessment',
        description: 'A progressive practice assessment across aptitude, verbal, and technical reasoning.',
        targetRoles: ['all students'],
        targetSkills: [],
        rounds,
        difficulty: 'mixed',
        retakeLimit: 3,
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  let assessmentChanged = false;
  for (const round of assessment.rounds) {
    const seededIds = seededContent.questionIds[round.category] || [];
    const existingIds = new Set(round.questionIds.map(String));
    for (const questionId of seededIds) {
      if (!existingIds.has(String(questionId))) {
        round.questionIds.push(questionId);
        assessmentChanged = true;
      }
    }
  }
  if (assessmentChanged) await assessment.save();

  console.log(`Learning content seed complete: ${seededContent.questions.inserted} new assessment questions, ${seededContent.interviews.inserted} new interview questions.`);
  console.log(`Question bank totals: ${JSON.stringify(seededContent.questions.byCategory)}; interview library: ${seededContent.interviews.totalSeeded}.`);
}

seed()
  .catch((error) => {
    console.error('[learning seed]', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await disconnectDatabase();
  });
