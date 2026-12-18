const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { outbox } = require('../services/emailService');
const AssessmentQuestion = require('../models/AssessmentQuestion');
const Assessment = require('../models/Assessment');
const { questionBank } = require('../seeders/assessmentQuestionBank');
const { interviewQuestions } = require('../seeders/mockInterviewQuestionBank');
const { seedLearningContent } = require('../seeders/seedLearningContent');

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await connectDatabase(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}, 240000);

afterAll(async () => {
  await disconnectDatabase();
  await mongo?.stop();
});

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  outbox.length = 0;
});

describe('Career Bridge API integration', () => {
  it('reports readiness when MongoDB is connected', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { status: 'ok', database: 'connected' },
    });
  });

  it('seeds the complete learning banks additively and idempotently', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const MockInterviewQuestion = require('../models/MockInterviewQuestion');
    const admin = await User.create({ name: 'Preserved Student', email: 'preserved@example.test', password: 'SecurePass!234', role: 'student' });
    await StudentProfile.create({ user: admin._id, branch: 'CSE' });
    const existingQuestion = await AssessmentQuestion.create({
      text: 'An unrelated administrator-authored question remains unchanged.',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 1,
      category: 'aptitude',
      topic: 'Custom topic',
      difficulty: 'hard',
    });

    const firstSeed = await seedLearningContent(questionBank, interviewQuestions);
    expect(firstSeed.questions.inserted).toBe(103);
    expect(firstSeed.questions.byCategory).toEqual({ aptitude: 30, verbal: 30, technical: 43 });
    expect(firstSeed.interviews.inserted).toBe(31);
    expect(await AssessmentQuestion.countDocuments({})).toBe(104);
    expect(await MockInterviewQuestion.countDocuments({})).toBe(31);

    const secondSeed = await seedLearningContent(questionBank, interviewQuestions);
    expect(secondSeed.questions.inserted).toBe(0);
    expect(secondSeed.interviews.inserted).toBe(0);
    expect(await AssessmentQuestion.countDocuments({})).toBe(104);
    expect(await StudentProfile.findOne({ user: admin._id, branch: 'CSE' })).toBeTruthy();
    expect(await AssessmentQuestion.findById(existingQuestion._id)).toMatchObject({ text: existingQuestion.text, topic: 'Custom topic' });
  });

  it('supports admin question CRUD and filters by round, topic, and difficulty', async () => {
    const User = require('../models/User');
    const { signAccessToken } = require('../utils/tokens');
    const admin = await User.create({ name: 'Question Admin', email: 'question-admin@example.test', password: 'SecurePass!234', role: 'admin' });
    const authorization = { Authorization: `Bearer ${signAccessToken(admin)}` };
    const created = await request(app).post('/api/assessments/admin/questions').set(authorization).send({
      text: 'Which operation solves this filtered bank test?',
      options: ['First', 'Second', 'Third', 'Fourth'],
      correctIndex: 2,
      explanation: 'The third option is correct for this test question.',
      category: 'aptitude',
      topic: 'Admin filter test',
      difficulty: 'hard',
      marks: 2,
    });
    expect(created.status).toBe(201);

    const filtered = await request(app)
      .get('/api/assessments/admin/questions?category=aptitude&topic=Admin%20filter%20test&difficulty=hard')
      .set(authorization);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toMatchObject({ total: 1 });
    expect(filtered.body.data.items[0]._id).toBe(created.body.data._id);

    const updated = await request(app)
      .patch(`/api/assessments/admin/questions/${created.body.data._id}`)
      .set(authorization)
      .send({ difficulty: 'easy' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.difficulty).toBe('easy');

    const removed = await request(app).delete(`/api/assessments/admin/questions/${created.body.data._id}`).set(authorization);
    expect(removed.status).toBe(200);
    expect(await AssessmentQuestion.countDocuments({ _id: created.body.data._id })).toBe(0);
  });

  it('serves canonical assessment round defaults to admins and preserves admin question-bank access', async () => {
    const User = require('../models/User');
    const { signAccessToken } = require('../utils/tokens');
    const admin = await User.create({ name: 'Assessment Config Admin', email: 'assessment-config@example.test', password: 'SecurePass!234', role: 'admin' });
    const student = await User.create({ name: 'Assessment Config Student', email: 'assessment-config-student@example.test', password: 'SecurePass!234', role: 'student' });
    const adminAuth = { Authorization: `Bearer ${signAccessToken(admin)}` };
    const studentAuth = { Authorization: `Bearer ${signAccessToken(student)}` };

    const defaults = await request(app).get('/api/assessments/admin/round-defaults').set(adminAuth);
    expect(defaults.status).toBe(200);
    expect(defaults.body.data.map((round) => [round.key, round.title, round.questionCount, round.durationMinutes, round.passingPercentage])).toEqual([
      ['aptitude', 'Aptitude', 10, 20, 60],
      ['verbal', 'Verbal', 10, 20, 60],
      ['technical', 'Technical', 15, 30, 60],
    ]);

    const questionBank = await request(app).get('/api/assessments/admin/questions?page=1&limit=5').set(adminAuth);
    expect(questionBank.status).toBe(200);
    expect(questionBank.body.data).toHaveProperty('items');
    expect(questionBank.body.data).toHaveProperty('total');

    const studentDefaults = await request(app).get('/api/assessments/admin/round-defaults').set(studentAuth);
    expect(studentDefaults.status).toBe(403);
  });

  it('randomizes unique question and option sets per student without exposing answer keys', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const AssessmentAttempt = require('../models/AssessmentAttempt');
    const { signAccessToken } = require('../utils/tokens');
    const students = await Promise.all(['random-a', 'random-b'].map(async (suffix) => {
      const student = await User.create({ name: suffix, email: `${suffix}@example.test`, password: 'SecurePass!234', role: 'student' });
      await StudentProfile.create({ user: student._id });
      return student;
    }));
    const bank = await Promise.all(Array.from({ length: 20 }, (_, index) => AssessmentQuestion.create({
      text: `Randomized aptitude prompt ${index + 1}`,
      options: [`Correct-${index}`, `Distractor-A-${index}`, `Distractor-B-${index}`, `Distractor-C-${index}`],
      correctIndex: 0,
      explanation: 'Private answer explanation.',
      category: 'aptitude',
      topic: 'Randomization',
      difficulty: 'medium',
    })));
    const categories = ['aptitude', 'verbal', 'technical'];
    const assessment = await Assessment.create({
      title: 'Question randomization check',
      targetRoles: ['all students'],
      difficulty: 'mixed',
      retakeLimit: 1,
      rounds: categories.map((key) => ({
        key,
        title: key,
        category: key,
        questionCount: key === 'aptitude' ? 8 : 1,
        durationMinutes: 10,
        passingPercentage: 60,
        questionIds: key === 'aptitude' ? bank.map((question) => question._id) : [],
      })),
    });
    const attempts = [];
    for (const student of students) {
      const response = await request(app)
        .post(`/api/assessments/${assessment._id}/rounds/aptitude/start`)
        .set({ Authorization: `Bearer ${signAccessToken(student)}` });
      expect(response.status).toBe(201);
      expect(response.body.data.questions).toHaveLength(8);
      for (const question of response.body.data.questions) {
        expect(question).not.toHaveProperty('correctIndex');
        expect(question).not.toHaveProperty('explanation');
      }
      const stored = await AssessmentAttempt.findById(response.body.data.id);
      expect(new Set(stored.questionsSnapshot.map((question) => String(question.questionId))).size).toBe(8);
      attempts.push({ response: response.body.data, stored });
    }
    const firstIds = attempts[0].stored.questionsSnapshot.map((question) => String(question.questionId)).sort();
    const secondIds = attempts[1].stored.questionsSnapshot.map((question) => String(question.questionId)).sort();
    expect(firstIds).not.toEqual(secondIds);
    expect(attempts[0].stored.questionsSnapshot.some((snapshot) => {
      const original = bank.find((question) => String(question._id) === String(snapshot.questionId));
      return snapshot.options[0] !== original.options[0];
    })).toBe(true);
    for (const snapshot of attempts[0].stored.questionsSnapshot) {
      const original = bank.find((question) => String(question._id) === String(snapshot.questionId));
      expect(snapshot.options[snapshot.correctIndex]).toBe(original.options[original.correctIndex]);
    }
  });

  it('keeps later rounds locked after failure and rejects expired or exhausted attempts', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const AssessmentAttempt = require('../models/AssessmentAttempt');
    const { signAccessToken } = require('../utils/tokens');
    const student = await User.create({ name: 'Retake Student', email: 'retake@example.test', password: 'SecurePass!234', role: 'student' });
    await StudentProfile.create({ user: student._id });
    const question = await AssessmentQuestion.create({
      text: 'Which option is the private correct response?',
      options: ['Correct', 'Incorrect one', 'Incorrect two', 'Incorrect three'],
      correctIndex: 0,
      category: 'aptitude',
      topic: 'Retake policy',
      difficulty: 'easy',
    });
    const categories = ['aptitude', 'verbal', 'technical'];
    const assessment = await Assessment.create({
      title: 'Retake policy check',
      targetRoles: ['all students'],
      retakeLimit: 1,
      rounds: categories.map((key) => ({
        key,
        title: key,
        category: key,
        questionCount: 1,
        durationMinutes: 10,
        passingPercentage: 60,
        questionIds: key === 'aptitude' ? [question._id] : [],
      })),
    });
    const authorization = { Authorization: `Bearer ${signAccessToken(student)}` };
    const started = await request(app).post(`/api/assessments/${assessment._id}/rounds/aptitude/start`).set(authorization);
    const activeAttempt = await AssessmentAttempt.findById(started.body.data.id);
    const wrongIndex = (activeAttempt.questionsSnapshot[0].correctIndex + 1) % 4;
    const failed = await request(app)
      .post(`/api/assessments/attempts/${started.body.data.id}/submit`)
      .set(authorization)
      .send({ answers: [{ questionId: String(question._id), selectedIndex: wrongIndex }] });
    expect(failed.status).toBe(200);
    expect(failed.body.data.passed).toBe(false);
    expect((await request(app).post(`/api/assessments/${assessment._id}/rounds/verbal/start`).set(authorization)).status).toBe(403);
    expect((await request(app).post(`/api/assessments/${assessment._id}/rounds/aptitude/start`).set(authorization)).status).toBe(403);

    const otherStudent = await User.create({ name: 'Expiry Student', email: 'expiry@example.test', password: 'SecurePass!234', role: 'student' });
    await StudentProfile.create({ user: otherStudent._id });
    const otherAuthorization = { Authorization: `Bearer ${signAccessToken(otherStudent)}` };
    const expiring = await request(app).post(`/api/assessments/${assessment._id}/rounds/aptitude/start`).set(otherAuthorization);
    await AssessmentAttempt.findByIdAndUpdate(expiring.body.data.id, { expiresAt: new Date(Date.now() - 1000) });
    const expiredSubmit = await request(app)
      .post(`/api/assessments/attempts/${expiring.body.data.id}/submit`)
      .set(otherAuthorization)
      .send({ answers: [] });
    expect(expiredSubmit.status).toBe(403);
    expect((await AssessmentAttempt.findById(expiring.body.data.id)).status).toBe('expired');
    const secondSubmit = await request(app)
      .post(`/api/assessments/attempts/${expiring.body.data.id}/submit`)
      .set(otherAuthorization)
      .send({ answers: [] });
    expect(secondSubmit.status).toBe(409);
  });

  it('serves interview guidance from MongoDB and stores completion separately per student', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const { signAccessToken } = require('../utils/tokens');
    await seedLearningContent(questionBank, interviewQuestions);
    const students = await Promise.all(['interview-a', 'interview-b'].map(async (suffix) => {
      const student = await User.create({ name: suffix, email: `${suffix}@example.test`, password: 'SecurePass!234', role: 'student' });
      await StudentProfile.create({ user: student._id });
      return student;
    }));
    const authorizations = students.map((student) => ({ Authorization: `Bearer ${signAccessToken(student)}` }));
    const firstList = await request(app).get('/api/interviews').set(authorizations[0]);
    expect(firstList.status).toBe(200);
    expect(firstList.body.data.total).toBe(31);
    expect(firstList.body.data.items.every((item) => item.answerPoints.length >= 2 && item.tips.length >= 1)).toBe(true);
    expect(new Set(firstList.body.data.items.map((item) => item.category))).toEqual(new Set(['hr', 'technical', 'project', 'fresher']));

    const questionId = firstList.body.data.items[0]._id;
    const completed = await request(app).patch(`/api/interviews/${questionId}/progress`).set(authorizations[0]).send({ completed: true });
    expect(completed.status).toBe(200);
    expect((await request(app).get('/api/interviews').set(authorizations[0])).body.data.completedCount).toBe(1);
    expect((await request(app).get('/api/interviews').set(authorizations[1])).body.data.completedCount).toBe(0);

    const uncompleted = await request(app).patch(`/api/interviews/${questionId}/progress`).set(authorizations[0]).send({ completed: false });
    expect(uncompleted.status).toBe(200);
    expect((await request(app).get('/api/interviews').set(authorizations[0])).body.data.completedCount).toBe(0);
  });

  it('registers a verified student with an immediate session and protects student routes', async () => {
    const registration = await request(app).post('/api/auth/register').send({
      name: 'Jordan Rivera',
      email: 'jordan@example.test',
      password: 'SecurePass!234',
      phone: '5550100',
    });

    expect(registration.status).toBe(201);
    expect(registration.body.data.user.isEmailVerified).toBe(true);
    expect(registration.body.data.token).toBeTruthy();
    expect(outbox.some((email) => email.to === 'jordan@example.test')).toBe(false);

    const login = await request(app).post('/api/auth/login').send({
      email: 'jordan@example.test',
      password: 'SecurePass!234',
    });
    expect(login.status).toBe(200);
    const registrationAuthorization = { Authorization: `Bearer ${registration.body.data.token}` };
    const authorization = { Authorization: `Bearer ${login.body.data.token}` };

    const registeredProfile = await request(app).get('/api/profile').set(registrationAuthorization);
    expect(registeredProfile.status).toBe(200);

    const profile = await request(app).get('/api/profile').set(authorization);
    expect(profile.status).toBe(200);
    expect(profile.body.data.profile.user).toBeTruthy();

    const invalidResume = await request(app)
      .post('/api/profile/resume')
      .set(authorization)
      .attach('resume', Buffer.from('not a PDF file'), { filename: 'resume.pdf', contentType: 'application/pdf' });
    expect(invalidResume.status).toBe(400);
    expect(invalidResume.body.message).toMatch(/content does not match/i);

    const adminOnly = await request(app).get('/api/analytics/overview').set(authorization);
    expect(adminOnly.status).toBe(403);
  });

  it('lists companies for admins and published opportunities for students', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const Company = require('../models/Company');
    const Opportunity = require('../models/Opportunity');
    const { signAccessToken } = require('../utils/tokens');
    const admin = await User.create({ name: 'Listing Admin', email: 'listing-admin@example.test', password: 'SecurePass!234', role: 'admin' });
    const student = await User.create({ name: 'Listing Student', email: 'listing-student@example.test', password: 'SecurePass!234', role: 'student' });
    await StudentProfile.create({ user: student._id });
    const company = await Company.create({ name: 'Listing Test Company' });
    const published = await Opportunity.create({
      company: company._id,
      title: 'Published Listing Role',
      type: 'placement',
      deadline: new Date(Date.now() + 86400000),
      status: 'published',
    });
    await Opportunity.create({
      company: company._id,
      title: 'Draft Listing Role',
      type: 'placement',
      deadline: new Date(Date.now() + 86400000),
      status: 'draft',
    });
    const adminAuth = { Authorization: `Bearer ${signAccessToken(admin)}` };
    const studentAuth = { Authorization: `Bearer ${signAccessToken(student)}` };

    const companies = await request(app).get('/api/companies?page=1&limit=100').set(adminAuth);
    expect(companies.status).toBe(200);
    expect(companies.body.data.items.map((item) => item.name)).toContain(company.name);

    const opportunities = await request(app).get('/api/opportunities').set(studentAuth);
    expect(opportunities.status).toBe(200);
    expect(opportunities.body.data.items).toHaveLength(1);
    expect(opportunities.body.data.items[0]).toMatchObject({ _id: String(published._id), company: { name: company.name } });
    expect(opportunities.body.data.items[0].eligibility.reasons).toContain('Upload a resume before applying.');
  });

  it('allows admins to create a company, list it, and create an opportunity with its MongoDB id', async () => {
    const User = require('../models/User');
    const Opportunity = require('../models/Opportunity');
    const { signAccessToken } = require('../utils/tokens');
    const admin = await User.create({ name: 'Company Admin', email: 'company-admin@example.test', password: 'SecurePass!234', role: 'admin' });
    const authorization = { Authorization: `Bearer ${signAccessToken(admin)}` };

    const createdCompany = await request(app)
      .post('/api/companies')
      .set(authorization)
      .send({ name: 'Created Through API', industry: 'Technology' });
    expect(createdCompany.status).toBe(201);
    expect(createdCompany.body.data._id).toMatch(/^[a-f\d]{24}$/i);

    const listedCompanies = await request(app).get('/api/companies?page=1&limit=100').set(authorization);
    expect(listedCompanies.status).toBe(200);
    expect(listedCompanies.body.data.items.map((item) => item._id)).toContain(createdCompany.body.data._id);

    const createdOpportunity = await request(app)
      .post('/api/opportunities')
      .set(authorization)
      .send({
        company: createdCompany.body.data._id,
        title: 'Created Company Role',
        type: 'placement',
        deadline: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(createdOpportunity.status).toBe(201);
    expect(String(createdOpportunity.body.data.company._id)).toBe(createdCompany.body.data._id);
    expect(await Opportunity.countDocuments({ company: createdCompany.body.data._id })).toBe(1);
  });

  it('keeps a saved application successful when notification delivery fails', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const Company = require('../models/Company');
    const Opportunity = require('../models/Opportunity');
    const Application = require('../models/Application');
    const Notification = require('../models/Notification');
    const { signAccessToken } = require('../utils/tokens');
    const student = await User.create({ name: 'Apply Student', email: 'apply-student@example.test', password: 'SecurePass!234', role: 'student' });
    await StudentProfile.create({
      user: student._id,
      resume: { originalName: 'resume.pdf', storedName: 'resume-test.pdf', mimeType: 'application/pdf' },
    });
    const company = await Company.create({ name: 'Application Test Company' });
    const opportunity = await Opportunity.create({
      company: company._id,
      title: 'Application Test Role',
      type: 'placement',
      deadline: new Date(Date.now() + 86400000),
      status: 'published',
    });
    const authorization = { Authorization: `Bearer ${signAccessToken(student)}` };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('notification storage unavailable'));

    const submitted = await request(app).post('/api/applications').set(authorization).send({ opportunityId: String(opportunity._id) });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.status).toBe('Applied');
    expect(await Application.countDocuments({ student: student._id, opportunity: opportunity._id })).toBe(1);

    const duplicate = await request(app).post('/api/applications').set(authorization).send({ opportunityId: String(opportunity._id) });
    expect(duplicate.status).toBe(409);
  });

  it('enforces aptitude, verbal, technical unlocks and server-side scoring', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const user = await User.create({
      name: 'Assessment Student',
      email: 'assessment@example.test',
      password: 'SecurePass!234',
      role: 'student',
    });
    await StudentProfile.create({ user: user._id, technicalSkills: ['JavaScript'] });

    const categories = ['aptitude', 'verbal', 'technical'];
    const questions = [];
    for (const category of categories) {
      questions.push(await AssessmentQuestion.create({
        text: `${category} check`,
        options: ['Correct', 'Wrong one', 'Wrong two', 'Wrong three'],
        correctIndex: 0,
        explanation: 'The first option is correct.',
        category,
        topic: `${category} basics`,
        difficulty: 'medium',
        marks: 2,
      }));
    }
    const assessment = await Assessment.create({
      title: 'Sequential readiness',
      targetRoles: ['all students'],
      targetSkills: [],
      difficulty: 'medium',
      retakeLimit: 2,
      rounds: categories.map((key, index) => ({
        key,
        title: key,
        category: key,
        questionCount: 1,
        durationMinutes: 10,
        passingPercentage: 50,
        questionIds: [questions[index]._id],
      })),
    });
    const token = require('../utils/tokens').signAccessToken(user);
    const authorization = { Authorization: `Bearer ${token}` };
    const Attempt = require('../models/AssessmentAttempt');
    const correctAnswersFor = async (id) => {
      const attempt = await Attempt.findById(id);
      return attempt.questionsSnapshot.map((question) => ({
        questionId: String(question.questionId),
        selectedIndex: question.correctIndex,
      }));
    };

    const listedAssessments = await request(app).get('/api/assessments').set(authorization);
    expect(listedAssessments.status).toBe(200);
    const listedAssessment = listedAssessments.body.data.find((item) => String(item._id) === String(assessment._id));
    expect(listedAssessment.accessible).toBe(true);
    expect(listedAssessment.rounds.map((round) => [round.key, round.unlocked, round.questionCount])).toEqual([
      ['aptitude', true, 1],
      ['verbal', false, 1],
      ['technical', false, 1],
    ]);

    const lockedVerbal = await request(app)
      .post(`/api/assessments/${assessment._id}/rounds/verbal/start`)
      .set(authorization);
    expect(lockedVerbal.status).toBe(403);

    const aptitudeStart = await request(app)
      .post(`/api/assessments/${assessment._id}/rounds/aptitude/start`)
      .set(authorization);
    expect(aptitudeStart.status).toBe(201);
    expect(aptitudeStart.body.data.questions[0].correctIndex).toBeUndefined();
    expect(aptitudeStart.body.data.questions[0].explanation).toBeUndefined();

    const attemptId = aptitudeStart.body.data.id;
    const answers = await correctAnswersFor(attemptId);
    const Notification = require('../models/Notification');
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('notification storage unavailable'));
    const submitted = await request(app)
      .post(`/api/assessments/attempts/${attemptId}/submit`)
      .set(authorization)
      .send({ answers });
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.passed).toBe(true);
    expect(submitted.body.data.percentage).toBe(100);
    expect(submitted.body.data.timeTakenSeconds).toBeGreaterThanOrEqual(0);

    const unlockedVerbal = await request(app)
      .post(`/api/assessments/${assessment._id}/rounds/verbal/start`)
      .set(authorization);
    expect(unlockedVerbal.status).toBe(201);
    const verbalSubmitted = await request(app)
      .post(`/api/assessments/attempts/${unlockedVerbal.body.data.id}/submit`)
      .set(authorization)
      .send({ answers: await correctAnswersFor(unlockedVerbal.body.data.id) });
    expect(verbalSubmitted.status).toBe(200);
    expect(verbalSubmitted.body.data.passed).toBe(true);

    const unlockedTechnical = await request(app)
      .post(`/api/assessments/${assessment._id}/rounds/technical/start`)
      .set(authorization);
    expect(unlockedTechnical.status).toBe(201);
    const technicalSubmitted = await request(app)
      .post(`/api/assessments/attempts/${unlockedTechnical.body.data.id}/submit`)
      .set(authorization)
      .send({ answers: await correctAnswersFor(unlockedTechnical.body.data.id) });
    expect(technicalSubmitted.status).toBe(200);
    expect(technicalSubmitted.body.data.passed).toBe(true);
  });

  it('deduplicates skipped deadline reminders and counts only active students in placement rate', async () => {
    const User = require('../models/User');
    const StudentProfile = require('../models/StudentProfile');
    const Company = require('../models/Company');
    const Opportunity = require('../models/Opportunity');
    const Application = require('../models/Application');
    const Notification = require('../models/Notification');
    const EmailLog = require('../models/EmailLog');
    const { sendDeadlineReminders } = require('../services/opportunityService');
    const { overview } = require('../services/analyticsService');
    const activeStudent = await User.create({
      name: 'Active Student',
      email: 'active@example.test',
      password: 'SecurePass!234',
      role: 'student',
      notificationPrefs: { emailReminders: false },
    });
    const inactiveStudent = await User.create({
      name: 'Inactive Student',
      email: 'inactive@example.test',
      password: 'SecurePass!234',
      role: 'student',
      isActive: false,
    });
    await StudentProfile.create({ user: activeStudent._id, branch: 'CSE', technicalSkills: ['React'] });
    await StudentProfile.create({ user: inactiveStudent._id, branch: 'IT', technicalSkills: ['React'] });
    const company = await Company.create({ name: 'Reminder Test Company' });
    const opportunity = await Opportunity.create({
      company: company._id,
      title: 'Reminder Test Role',
      type: 'placement',
      requiredSkills: ['React'],
      deadline: new Date(Date.now() + 12 * 60 * 60 * 1000),
      status: 'published',
    });

    await sendDeadlineReminders();
    await sendDeadlineReminders();

    expect(await Notification.countDocuments({ user: activeStudent._id, type: 'reminder' })).toBe(1);
    expect(await EmailLog.findOne({ user: activeStudent._id, opportunity: opportunity._id, type: 'deadline_reminder', status: 'skipped' })).toBeTruthy();

    await Application.create({ student: activeStudent._id, opportunity: opportunity._id, status: 'Selected' });
    await Application.create({ student: inactiveStudent._id, opportunity: opportunity._id, status: 'Selected' });
    const analytics = await overview();

    expect(analytics.totals.students).toBe(1);
    expect(analytics.totals.placed).toBe(1);
    expect(analytics.totals.placementPercentage).toBe(100);
  });

  it('enforces admin-only opportunity management and allows admin list access', async () => {
    const User = require('../models/User');
    const Company = require('../models/Company');
    const { signAccessToken } = require('../utils/tokens');

    const admin = await User.create({ name: 'Opportunity Admin', email: 'opportunity-admin@example.test', password: 'SecurePass!234', role: 'admin' });
    const student = await User.create({ name: 'Opportunity Student', email: 'opportunity-student@example.test', password: 'SecurePass!234', role: 'student' });
    const company = await Company.create({ name: 'Opportunity Authorization Company' });

    const adminAuth = { Authorization: `Bearer ${signAccessToken(admin)}` };
    const studentAuth = { Authorization: `Bearer ${signAccessToken(student)}` };

    const adminList = await request(app).get('/api/opportunities/admin').set(adminAuth);
    expect(adminList.status).toBe(200);

    const studentList = await request(app).get('/api/opportunities/admin').set(studentAuth);
    expect(studentList.status).toBe(403);
    expect(studentList.body.message).toBe('You do not have access to this resource.');

    const studentCreate = await request(app).post('/api/opportunities').set(studentAuth).send({
      company: company._id,
      title: 'Student-created role',
      type: 'placement',
      deadline: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(studentCreate.status).toBe(403);

    const adminCreate = await request(app).post('/api/opportunities').set(adminAuth).send({
      company: company._id,
      title: 'Admin-created role',
      type: 'placement',
      deadline: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(adminCreate.status).toBe(201);
  });
});
