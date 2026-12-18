require('dotenv').config();

const mongoose = require('mongoose');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const Company = require('../models/Company');
const Opportunity = require('../models/Opportunity');
const Assessment = require('../models/Assessment');
const { ensureAdmin } = require('../services/authService');
const { questionBank } = require('./assessmentQuestionBank');
const { interviewQuestions } = require('./mockInterviewQuestionBank');
const { seedLearningContent } = require('./seedLearningContent');
const { createDefaultRounds } = require('../utils/assessmentDefaults');
const { seedCompanies } = require('./seedCompanies');

async function getOrCreateStudent() {
  const email = (process.env.SEED_STUDENT_EMAIL || 'student@careerbridge.test').toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: process.env.SEED_STUDENT_NAME || 'Aarav Mehta',
      email,
      password: process.env.SEED_STUDENT_PASSWORD || 'CareerBridgeStudent!2026',
      role: 'student',
      isActive: true,
    });
  }
  await StudentProfile.findOneAndUpdate(
    { user: user._id },
    {
      $setOnInsert: {
        college: 'Northstar Institute of Technology',
        course: 'B.Tech',
        branch: 'CSE',
        semester: 7,
        graduationYear: new Date().getFullYear() + 1,
        activeBacklogs: 0,
        totalBacklogs: 0,
        technicalSkills: ['JavaScript', 'React', 'Node.js', 'MongoDB'],
        softSkills: ['Communication', 'Teamwork'],
        projects: [{ title: 'Campus Connect', description: 'A student-led event and opportunity portal.', technologies: ['React', 'Node.js', 'MongoDB'] }],
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return user;
}

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed data is disabled in production.');
  await connectDatabase();
  await ensureAdmin();
  await seedCompanies();
  const student = await getOrCreateStudent();

  const deadline = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);
  const opportunityData = [
    { company: 'Northstar Labs', title: 'Graduate Software Engineer', type: 'placement', workMode: 'hybrid', location: 'Bengaluru', packageCTC: 900000, requiredSkills: ['JavaScript', 'React', 'Node.js'], eligibleCourses: ['B.Tech', 'M.Tech'], eligibleBranches: ['CSE', 'IT', 'AIML'], maxActiveBacklogs: 0, graduationYears: [new Date().getFullYear() + 1], vacancies: 4, selectionProcess: 'Online assessment, technical interviews, and team discussion.', status: 'published', deadline },
    { company: 'Greenfield Systems', title: 'Data Platform Intern', type: 'internship', workMode: 'remote', location: 'India', stipend: 30000, requiredSkills: ['MongoDB', 'JavaScript'], eligibleCourses: ['B.Tech', 'M.Tech', 'MCA'], eligibleBranches: ['CSE', 'IT', 'AIML'], maxActiveBacklogs: 1, graduationYears: [new Date().getFullYear(), new Date().getFullYear() + 1], vacancies: 3, selectionProcess: 'Portfolio review and technical conversation.', status: 'published', deadline },
  ];
  for (const data of opportunityData) {
    await Opportunity.findOneAndUpdate(
      { company: data.company, title: data.title },
      { $setOnInsert: { ...data, createdBy: student._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  const seededContent = await seedLearningContent(questionBank, interviewQuestions);
  const questionIds = seededContent.questionIds;

  const rounds = createDefaultRounds(questionIds);
  const readinessAssessment = await Assessment.findOneAndUpdate(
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
        createdBy: (await User.findOne({ role: 'admin' }))?._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  let assessmentChanged = false;
  for (const round of readinessAssessment.rounds) {
    const seededIds = questionIds[round.category] || [];
    const existingIds = new Set(round.questionIds.map(String));
    for (const questionId of seededIds) {
      if (!existingIds.has(String(questionId))) {
        round.questionIds.push(questionId);
        assessmentChanged = true;
      }
    }
  }
  if (assessmentChanged) await readinessAssessment.save();

  console.log(`Seeded assessment questions: ${seededContent.questions.inserted} new (${JSON.stringify(seededContent.questions.byCategory)} available); mock interview questions: ${seededContent.interviews.inserted} new (${seededContent.interviews.totalSeeded} available).`);
  console.log(`Seeded Career Bridge data. Admin: ${process.env.ADMIN_EMAIL || 'configured via ADMIN_EMAIL'}; student: ${student.email}`);
}

seed()
  .catch((error) => {
    console.error('[seed]', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await disconnectDatabase();
  });
