const Assessment = require('../models/Assessment');
const AssessmentQuestion = require('../models/AssessmentQuestion');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { AppError } = require('../utils/errors');
const { uniqueSkills } = require('../utils/skills');
const { notifyUser } = require('./notificationService');
const { assessmentEmail, escapeHtml } = require('../templates/emails');

function clientUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

function studentCanAccess(profile, assessment) {
  const targets = uniqueSkills(assessment.targetSkills || []).map((skill) => skill.toLowerCase());
  const roles = (assessment.targetRoles || []).map((role) => role.trim().toLowerCase()).filter(Boolean);
  if (!targets.length && !roles.length) return true;
  const skills = new Set(uniqueSkills(profile?.technicalSkills || []).map((skill) => skill.toLowerCase()));
  const skillOk = targets.some((skill) => skills.has(skill));
  const haystack = `${profile?.course || ''} ${profile?.branch || ''}`.toLowerCase();
  const roleOk = roles.some((role) => role === 'all students' || haystack.includes(role));
  return skillOk || roleOk;
}

function publicQuestion(question) {
  return {
    questionId: question.questionId,
    text: question.text,
    options: question.options,
    marks: question.marks,
    topic: question.topic,
  };
}

function presentAttempt(attempt, { includeReview = false } = {}) {
  const remainingSeconds = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000));
  const base = {
    id: attempt._id,
    assessment: attempt.assessment,
    round: attempt.round,
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: attempt.submittedAt,
    timeTakenSeconds: attempt.timeTakenSeconds,
    remainingSeconds,
    questions: (attempt.questionsSnapshot || []).map(publicQuestion),
    answers: attempt.answers || [],
    totalQuestions: attempt.totalQuestions,
    correctCount: attempt.status === 'in_progress' ? undefined : attempt.correctCount,
    incorrectCount: attempt.status === 'in_progress' ? undefined : attempt.incorrectCount,
    unansweredCount: attempt.status === 'in_progress' ? undefined : attempt.unansweredCount,
    marksObtained: attempt.status === 'in_progress' ? undefined : attempt.marksObtained,
    totalMarks: attempt.status === 'in_progress' ? undefined : attempt.totalMarks,
    percentage: attempt.status === 'in_progress' ? undefined : attempt.percentage,
    passed: attempt.status === 'in_progress' ? undefined : attempt.passed,
  };
  if (includeReview) {
    base.review = (attempt.questionsSnapshot || []).map((question) => {
      const answer = (attempt.answers || []).find((item) => String(item.questionId) === String(question.questionId));
      return {
        questionId: question.questionId,
        text: question.text,
        options: question.options,
        topic: question.topic,
        marks: question.marks,
        selectedIndex: answer ? answer.selectedIndex : null,
        correctIndex: question.correctIndex,
        explanation: question.explanation,
        isCorrect: answer && answer.selectedIndex === question.correctIndex,
      };
    });
    base.suggestions = suggestionsFor(attempt);
  }
  return base;
}

function suggestionsFor(attempt) {
  const missed = new Set();
  for (const question of attempt.questionsSnapshot || []) {
    const answer = (attempt.answers || []).find((item) => String(item.questionId) === String(question.questionId));
    if (!answer || answer.selectedIndex !== question.correctIndex) missed.add(question.topic);
  }
  if (attempt.status === 'expired') {
    return ['This attempt expired before it was submitted, so the next round stays locked. Start a new attempt if retakes remain.'];
  }
  if (attempt.passed) {
    return missed.size
      ? [`You passed. Review these topics before the next round: ${[...missed].join(', ')}.`]
      : ['You passed this round. Continue to the next unlocked round.'];
  }
  return missed.size
    ? [`Revise these topics before retaking: ${[...missed].join(', ')}.`, 'The next round stays locked until this round is passed.']
    : ['The next round stays locked until this round is passed.'];
}

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function scoreAttempt(attempt) {
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  let marks = 0;
  let total = 0;
  for (const question of attempt.questionsSnapshot) {
    total += question.marks || 1;
    const answer = (attempt.answers || []).find((item) => String(item.questionId) === String(question.questionId));
    if (!answer || answer.selectedIndex == null) unanswered += 1;
    else if (Number(answer.selectedIndex) === Number(question.correctIndex)) {
      correct += 1;
      marks += question.marks || 1;
    } else incorrect += 1;
  }
  attempt.totalQuestions = attempt.questionsSnapshot.length;
  attempt.correctCount = correct;
  attempt.incorrectCount = incorrect;
  attempt.unansweredCount = unanswered;
  attempt.marksObtained = marks;
  attempt.totalMarks = total;
  attempt.percentage = total ? Math.round((marks / total) * 100) : 0;
}

async function pickQuestions(round, assessmentDifficulty) {
  const difficultyFilter = assessmentDifficulty && assessmentDifficulty !== 'mixed'
    ? { difficulty: assessmentDifficulty }
    : {};
  const categoryFilter = { isActive: true, category: round.category, ...difficultyFilter };
  let selected = [];
  if (round.questionIds?.length) {
    selected = await AssessmentQuestion.find({
      _id: { $in: round.questionIds },
      ...categoryFilter,
    });
  }
  if (selected.length < round.questionCount) {
    const more = await AssessmentQuestion.aggregate([
      {
        $match: {
          ...categoryFilter,
          _id: { $nin: selected.map((question) => question._id) },
        },
      },
      { $sample: { size: round.questionCount - selected.length } },
    ]);
    selected = selected.concat(more);
  }
  if (selected.length < round.questionCount) {
    throw new AppError(
      `Not enough active ${round.category} questions. Required ${round.questionCount}, available ${selected.length}.`,
      400
    );
  }
  return shuffle(selected)
    .slice(0, round.questionCount)
    .map((question) => {
      const options = shuffle(question.options.map((text, index) => ({ text, index })));
      return {
        questionId: question._id,
        text: question.text,
        options: options.map((option) => option.text),
        marks: question.marks || 1,
        topic: question.topic,
        correctIndex: options.findIndex((option) => option.index === question.correctIndex),
        explanation: question.explanation || '',
      };
    });
}

async function roundProgress(studentId, assessment) {
  const attempts = await AssessmentAttempt.find({ student: studentId, assessment: assessment._id }).sort({ attemptNumber: 1 });
  return assessment.rounds.map((round, index) => {
    const mine = attempts.filter((attempt) => attempt.round === round.key);
    const passed = mine.some((attempt) => attempt.status === 'submitted' && attempt.passed);
    const previous = index === 0 ? null : assessment.rounds[index - 1];
    const previousPassed = index === 0 || attempts.some((attempt) => attempt.round === previous.key && attempt.status === 'submitted' && attempt.passed);
    const best = mine.filter((attempt) => attempt.status !== 'in_progress').sort((a, b) => b.percentage - a.percentage)[0];
    const open = mine.find((attempt) => attempt.status === 'in_progress' && attempt.expiresAt > new Date());
    return {
      key: round.key,
      title: round.title,
      category: round.category,
      questionCount: round.questionCount,
      durationMinutes: round.durationMinutes,
      passingPercentage: round.passingPercentage,
      unlocked: previousPassed,
      passed,
      attemptsUsed: mine.length,
      attemptsRemaining: Math.max(0, assessment.retakeLimit - mine.length),
      bestPercentage: best ? best.percentage : null,
      inProgressAttemptId: open ? open._id : null,
    };
  });
}

async function listForStudent(user) {
  const profile = await StudentProfile.findOne({ user: user._id });
  const assessments = await Assessment.find({ isActive: true }).sort({ createdAt: -1 });
  const items = [];
  for (const assessment of assessments) {
    const rounds = await roundProgress(user._id, assessment);
    items.push({
      ...assessment.toObject(),
      accessible: studentCanAccess(profile, assessment),
      rounds,
    });
  }
  return items;
}

async function getForStudent(user, id) {
  const assessment = await Assessment.findById(id);
  if (!assessment || !assessment.isActive) throw new AppError('Assessment not found.', 404);
  const profile = await StudentProfile.findOne({ user: user._id });
  const rounds = await roundProgress(user._id, assessment);
  return {
    ...assessment.toObject(),
    accessible: studentCanAccess(profile, assessment),
    rounds,
  };
}

async function closeIfExpired(attempt) {
  if (attempt.status === 'in_progress' && attempt.expiresAt <= new Date()) {
    scoreAttempt(attempt);
    attempt.timeTakenSeconds = Math.max(0, Math.floor((attempt.expiresAt.getTime() - attempt.startedAt.getTime()) / 1000));
    attempt.status = 'expired';
    attempt.passed = false;
    attempt.submittedAt = attempt.expiresAt;
    await attempt.save();
  }
  return attempt;
}

async function startAttempt(user, assessmentId, roundKey) {
  const assessment = await Assessment.findById(assessmentId);
  if (!assessment || !assessment.isActive) throw new AppError('Assessment not found.', 404);
  const profile = await StudentProfile.findOne({ user: user._id });
  if (!studentCanAccess(profile, assessment)) {
    throw new AppError('This assessment is not assigned to your skills or branch.', 403);
  }
  const roundIndex = assessment.rounds.findIndex((round) => round.key === roundKey);
  if (roundIndex < 0) throw new AppError('Round not found.', 404);
  const progress = await roundProgress(user._id, assessment);
  const roundState = progress[roundIndex];
  if (!roundState.unlocked) {
    throw new AppError('This round is locked. Pass the previous round before opening it.', 403);
  }
  const existing = await AssessmentAttempt.find({ student: user._id, assessment: assessment._id, round: roundKey });
  for (const attempt of existing) await closeIfExpired(attempt);
  const resumable = existing.find((attempt) => attempt.status === 'in_progress' && attempt.expiresAt > new Date());
  if (resumable) return presentAttempt(resumable);
  const used = await AssessmentAttempt.countDocuments({ student: user._id, assessment: assessment._id, round: roundKey });
  if (used >= assessment.retakeLimit) {
    throw new AppError('You have used all attempts for this round.', 403);
  }
  const round = assessment.rounds[roundIndex];
  const questions = await pickQuestions(round, assessment.difficulty);
  const startedAt = new Date();
  const attempt = await AssessmentAttempt.create({
    student: user._id,
    assessment: assessment._id,
    round: round.key,
    attemptNumber: used + 1,
    status: 'in_progress',
    startedAt,
    expiresAt: new Date(startedAt.getTime() + round.durationMinutes * 60 * 1000),
    questionsSnapshot: questions,
    answers: [],
  });
  return presentAttempt(attempt);
}

async function getAttempt(user, id) {
  const attempt = await AssessmentAttempt.findOne({ _id: id, student: user._id });
  if (!attempt) throw new AppError('Attempt not found.', 404);
  await closeIfExpired(attempt);
  return presentAttempt(attempt);
}

async function saveAnswers(user, id, answers) {
  const attempt = await AssessmentAttempt.findOne({ _id: id, student: user._id });
  if (!attempt) throw new AppError('Attempt not found.', 404);
  if (attempt.status !== 'in_progress') throw new AppError('This attempt is already closed.', 409);
  if (attempt.expiresAt <= new Date()) {
    await closeIfExpired(attempt);
    throw new AppError('The attempt timer has expired.', 403);
  }
  const allowed = new Set(attempt.questionsSnapshot.map((question) => String(question.questionId)));
  const uniqueAnswers = new Map();
  for (const answer of answers || []) {
    if (!allowed.has(String(answer.questionId))) continue;
    uniqueAnswers.set(String(answer.questionId), {
      questionId: answer.questionId,
      selectedIndex: answer.selectedIndex == null || answer.selectedIndex === '' ? null : Number(answer.selectedIndex),
    });
  }
  attempt.answers = [...uniqueAnswers.values()];
  await attempt.save();
  return presentAttempt(attempt);
}

async function submitAttempt(user, id, answers) {
  if (answers) await saveAnswers(user, id, answers);
  const attempt = await AssessmentAttempt.findOne({ _id: id, student: user._id });
  if (!attempt) throw new AppError('Attempt not found.', 404);
  if (attempt.status !== 'in_progress') throw new AppError('This attempt is already closed.', 409);
  if (attempt.expiresAt <= new Date()) {
    await closeIfExpired(attempt);
    throw new AppError('The attempt timer has expired.', 403);
  }
  const assessment = await Assessment.findById(attempt.assessment);
  const round = assessment.rounds.find((item) => item.key === attempt.round);
  scoreAttempt(attempt);
  attempt.status = 'submitted';
  attempt.submittedAt = new Date();
  attempt.timeTakenSeconds = Math.max(0, Math.floor((attempt.submittedAt.getTime() - attempt.startedAt.getTime()) / 1000));
  attempt.passed = attempt.percentage >= round.passingPercentage;
  await attempt.save();
  try {
    await notifyUser({
      user,
      title: attempt.passed ? 'Round passed' : 'Round not passed',
      message: attempt.passed
        ? `You passed ${round.title} in ${assessment.title}.`
        : `You did not pass ${round.title}. The next round remains locked.`,
      type: 'assessment',
      link: `/student/results/${attempt._id}`,
      email: {
        to: user.email,
        subject: `Assessment result: ${assessment.title}`,
        html: `<p>Hello ${escapeHtml(user.name)},</p><p>Your ${escapeHtml(round.title)} result is ${attempt.percentage}%. The passing mark is ${round.passingPercentage}%.</p>`,
        pref: user.notificationPrefs?.emailAssessments !== false,
      },
    });
  } catch (error) {
    console.error('[assessment notification]', error.message);
  }
  return presentAttempt(attempt, { includeReview: true });
}

async function resultForStudent(user, id) {
  const attempt = await AssessmentAttempt.findOne({ _id: id, student: user._id });
  if (!attempt) throw new AppError('Result not found.', 404);
  if (attempt.status === 'in_progress') throw new AppError('Submit the attempt before viewing the result.', 403);
  const assessment = await Assessment.findById(attempt.assessment).select('title rounds');
  return { ...presentAttempt(attempt, { includeReview: true }), assessment };
}

async function listResults(user) {
  const attempts = await AssessmentAttempt.find({
    student: user._id,
    status: { $in: ['submitted', 'expired'] },
  }).sort({ createdAt: -1 });
  const assessments = await Assessment.find({ _id: { $in: attempts.map((attempt) => attempt.assessment) } }).select('title rounds');
  const map = new Map(assessments.map((assessment) => [String(assessment._id), assessment]));
  return attempts.map((attempt) => ({
    ...presentAttempt(attempt),
    assessmentTitle: map.get(String(attempt.assessment))?.title || 'Assessment',
    passingPercentage: map.get(String(attempt.assessment))?.rounds?.find((round) => round.key === attempt.round)?.passingPercentage,
  }));
}

async function notifyStudents(assessment) {
  const students = await User.find({ role: 'student', isActive: true });
  const profiles = await StudentProfile.find({ user: { $in: students.map((student) => student._id) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  for (const student of students) {
    if (!studentCanAccess(profileMap.get(String(student._id)), assessment)) continue;
    const message = assessmentEmail({
      name: student.name,
      title: assessment.title,
      link: `${clientUrl()}/student/assessments/${assessment._id}`,
    });
    await notifyUser({
      user: student,
      title: 'Mock assessment available',
      message: `${assessment.title} is ready. Pass each round to unlock the next one.`,
      type: 'assessment',
      link: `/student/assessments/${assessment._id}`,
      email: {
        to: student.email,
        ...message,
        pref: student.notificationPrefs?.emailAssessments !== false,
      },
    });
  }
}

function normalizeAssessment(payload) {
  return {
    title: payload.title?.trim(),
    description: payload.description?.trim() || '',
    targetRoles: payload.targetRoles || [],
    targetSkills: uniqueSkills(payload.targetSkills || []),
    difficulty: payload.difficulty || 'mixed',
    retakeLimit: Number(payload.retakeLimit || 3),
    isActive: payload.isActive !== false,
    rounds: (payload.rounds || []).map((round) => ({
      key: round.key,
      title: round.title,
      category: round.category,
      questionCount: Number(round.questionCount),
      durationMinutes: Number(round.durationMinutes),
      passingPercentage: Number(round.passingPercentage),
      questionIds: round.questionIds || [],
    })),
  };
}

function validateRoundSequence(rounds) {
  const required = ['aptitude', 'verbal', 'technical'];
  if (!Array.isArray(rounds) || rounds.length !== required.length) {
    throw new AppError('Assessments require aptitude, verbal, and technical rounds.', 400);
  }
  rounds.forEach((round, index) => {
    if (round.key !== required[index] || round.category !== required[index]) {
      throw new AppError('Assessment rounds must be ordered aptitude, verbal, then technical.', 400);
    }
  });
}

async function createAssessment(payload, actor) {
  const normalized = normalizeAssessment(payload);
  validateRoundSequence(normalized.rounds);
  const assessment = await Assessment.create({ ...normalized, createdBy: actor._id });
  if (assessment.isActive) {
    if (process.env.NODE_ENV === 'test') await notifyStudents(assessment);
    else setImmediate(() => notifyStudents(assessment).catch((error) => console.error('[assessment-email]', error.message)));
  }
  return assessment;
}

async function listAssessmentsAdmin() {
  return Assessment.find().sort({ createdAt: -1 });
}

async function updateAssessment(id, payload) {
  const existing = await Assessment.findById(id);
  if (!existing) throw new AppError('Assessment not found.', 404);
  const wasActive = existing.isActive;
  const normalized = normalizeAssessment({ ...existing.toObject(), ...payload });
  validateRoundSequence(normalized.rounds);
  Object.assign(existing, normalized);
  await existing.save();
  if (!wasActive && existing.isActive) {
    if (process.env.NODE_ENV === 'test') await notifyStudents(existing);
    else setImmediate(() => notifyStudents(existing).catch((error) => console.error('[assessment-email]', error.message)));
  }
  return existing;
}

async function deleteAssessment(id) {
  const attempts = await AssessmentAttempt.countDocuments({ assessment: id });
  if (attempts) throw new AppError('This assessment has attempts. Mark it inactive instead of deleting it.', 400);
  const assessment = await Assessment.findByIdAndDelete(id);
  if (!assessment) throw new AppError('Assessment not found.', 404);
}

async function listQuestions(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.topic) filter.topic = query.topic;
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.active === 'true') filter.isActive = true;
  if (query.active === 'false') filter.isActive = false;
  if (query.q) filter.text = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const [items, total] = await Promise.all([
    AssessmentQuestion.find(filter).sort({ category: 1, topic: 1 }).skip((page - 1) * limit).limit(limit),
    AssessmentQuestion.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function questionFacets() {
  const [topics, counts] = await Promise.all([
    AssessmentQuestion.distinct('topic'),
    AssessmentQuestion.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);
  return { topics: topics.sort(), counts };
}

async function createQuestion(payload) {
  return AssessmentQuestion.create(payload);
}

async function updateQuestion(id, payload) {
  const question = await AssessmentQuestion.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  if (!question) throw new AppError('Question not found.', 404);
  return question;
}

async function deleteQuestion(id) {
  const question = await AssessmentQuestion.findByIdAndDelete(id);
  if (!question) throw new AppError('Question not found.', 404);
  await Assessment.updateMany({}, { $pull: { 'rounds.$[].questionIds': question._id } });
}

async function adminResults(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const filter = { status: { $in: ['submitted', 'expired'] } };
  if (query.assessment) filter.assessment = query.assessment;
  if (query.round) filter.round = query.round;
  if (query.passed === 'true') filter.passed = true;
  if (query.passed === 'false') filter.passed = false;
  const [items, total] = await Promise.all([
    AssessmentAttempt.find(filter)
      .populate('student', 'name email')
      .populate('assessment', 'title')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AssessmentAttempt.countDocuments(filter),
  ]);
  return {
    items: items.map((attempt) => ({
      ...presentAttempt(attempt),
      student: attempt.student,
      assessmentTitle: attempt.assessment?.title,
    })),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

module.exports = {
  studentCanAccess,
  listForStudent,
  getForStudent,
  startAttempt,
  getAttempt,
  saveAnswers,
  submitAttempt,
  resultForStudent,
  listResults,
  createAssessment,
  listAssessmentsAdmin,
  updateAssessment,
  deleteAssessment,
  listQuestions,
  questionFacets,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  adminResults,
};
