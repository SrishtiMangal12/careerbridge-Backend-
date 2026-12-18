const Application = require('../models/Application');
const Opportunity = require('../models/Opportunity');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { AppError } = require('../utils/errors');
const { APPLICATION_STATUSES } = require('../utils/constants');
const { toCsv } = require('../utils/csv');
const { evaluateEligibility, buildSkillMatch } = require('./eligibilityService');
const { notifyUser } = require('./notificationService');
const { applicationEmail } = require('../templates/emails');

async function apply(user, opportunityId) {
  const opportunity = await Opportunity.findById(opportunityId).populate('company');
  if (!opportunity) throw new AppError('Opportunity not found.', 404);
  const profile = await StudentProfile.findOne({ user: user._id });
  const existing = await Application.findOne({ student: user._id, opportunity: opportunityId });
  if (existing) throw new AppError('You have already applied to this opportunity.', 409);
  const decision = evaluateEligibility({
    user,
    profile,
    opportunity,
    alreadyApplied: false,
  });
  if (!decision.eligible) {
    throw new AppError('You are not eligible to apply.', 403, { reasons: decision.reasons });
  }
  if (!profile?.resume?.storedName) {
    throw new AppError('Upload a resume before applying.', 400);
  }
  const skillMatch = buildSkillMatch(profile, opportunity);
  let application;
  try {
    application = await Application.create({
      student: user._id,
      opportunity: opportunity._id,
      status: 'Applied',
      resume: {
        originalName: profile.resume.originalName,
        storedName: profile.resume.storedName,
        mimeType: profile.resume.mimeType,
      },
      skillMatch: {
        percentage: skillMatch.percentage,
        matchedSkills: skillMatch.matched,
        missingSkills: skillMatch.missing,
      },
      statusHistory: [{
        from: '',
        to: 'Applied',
        updatedBy: user._id,
        remarks: 'Application submitted',
        at: new Date(),
      }],
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError('You have already applied to this opportunity.', 409);
    throw error;
  }

  try {
    await notifyUser({
      user,
      title: 'Application submitted',
      message: `Your application for ${opportunity.title} was submitted.`,
      type: 'application',
      link: `/student/applications/${application._id}`,
      email: {
        to: user.email,
        ...applicationEmail({ name: user.name, title: opportunity.title, status: 'Applied', remarks: '' }),
        pref: user.notificationPrefs?.emailApplications !== false,
      },
    });
    const admins = await User.find({ role: 'admin', isActive: true });
    for (const admin of admins) {
      await notifyUser({
        user: admin,
        title: 'New application',
        message: `${user.name} applied for ${opportunity.title}.`,
        type: 'application',
        link: '/admin/applications',
      });
    }
  } catch (error) {
    console.error('[application notification]', error.message);
  }

  return Application.findById(application._id).populate({
    path: 'opportunity',
    populate: { path: 'company' },
  });
}

async function listMine(userId) {
  return Application.find({ student: userId })
    .populate({ path: 'opportunity', populate: { path: 'company' } })
    .sort({ createdAt: -1 });
}

async function getMine(userId, id) {
  const application = await Application.findOne({ _id: id, student: userId })
    .populate({ path: 'opportunity', populate: { path: 'company' } });
  if (!application) throw new AppError('Application not found.', 404);
  return application;
}

function applicationFilter(query) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.opportunity) filter.opportunity = query.opportunity;
  return filter;
}

async function listAdmin(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const filter = applicationFilter(query);
  const studentMatch = {};
  if (query.q) {
    const regex = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const students = await User.find({ role: 'student', $or: [{ name: regex }, { email: regex }] }).select('_id');
    filter.student = { $in: students.map((student) => student._id) };
  }
  if (query.branch) {
    const profiles = await StudentProfile.find({ branch: query.branch }).select('user');
    const ids = profiles.map((profile) => profile.user);
    filter.student = filter.student
      ? { $in: ids.filter((id) => filter.student.$in.some((item) => String(item) === String(id))) }
      : { $in: ids };
  }
  const [items, total] = await Promise.all([
    Application.find(filter)
      .populate('student', 'name email profilePhoto')
      .populate({ path: 'opportunity', populate: { path: 'company' } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Application.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), studentMatch };
}

async function updateStatus(id, actor, { status, remarks = '' }) {
  if (!APPLICATION_STATUSES.includes(status)) throw new AppError('Choose a valid application status.', 400);
  const application = await Application.findById(id).populate({ path: 'opportunity', populate: 'company' });
  if (!application) throw new AppError('Application not found.', 404);
  const previous = application.status;
  if (previous === status && !remarks) return application;
  application.statusHistory.push({
    from: previous,
    to: status,
    updatedBy: actor._id,
    remarks,
    at: new Date(),
  });
  application.status = status;
  application.remarks = remarks;
  await application.save();
  const student = await User.findById(application.student);
  if (student) {
    await notifyUser({
      user: student,
      title: `Application ${status.toLowerCase()}`,
      message: `${application.opportunity.title} is now marked ${status}.${remarks ? ` ${remarks}` : ''}`,
      type: 'application',
      link: `/student/applications/${application._id}`,
      email: {
        to: student.email,
        ...applicationEmail({
          name: student.name,
          title: application.opportunity.title,
          status,
          remarks,
        }),
        pref: student.notificationPrefs?.emailApplications !== false,
      },
    });
  }
  return application;
}

async function bulkShortlist(ids, actor, remarks = 'Shortlisted by the placement office.') {
  const applications = await Application.find({ _id: { $in: ids } });
  let updated = 0;
  const skipped = [];
  for (const application of applications) {
    if (application.status !== 'Applied') {
      skipped.push(application._id);
      continue;
    }
    await updateStatus(application._id, actor, { status: 'Shortlisted', remarks });
    updated += 1;
  }
  return { updated, skipped: skipped.length };
}

async function exportCsv(query) {
  const filter = applicationFilter(query);
  const items = await Application.find(filter)
    .populate('student', 'name email phone')
    .populate({ path: 'opportunity', populate: 'company' })
    .sort({ createdAt: -1 });
  const profiles = await StudentProfile.find({ user: { $in: items.map((item) => item.student?._id).filter(Boolean) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  const csv = toCsv(items, [
    { header: 'Student', value: (row) => row.student?.name },
    { header: 'Email', value: (row) => row.student?.email },
    { header: 'Phone', value: (row) => row.student?.phone },
    { header: 'Branch', value: (row) => profileMap.get(String(row.student?._id))?.branch },
    { header: 'Course', value: (row) => profileMap.get(String(row.student?._id))?.course },
    { header: 'Graduation year', value: (row) => profileMap.get(String(row.student?._id))?.graduationYear },
    { header: 'Active backlogs', value: (row) => profileMap.get(String(row.student?._id))?.activeBacklogs },
    { header: 'Opportunity', value: (row) => row.opportunity?.title },
    { header: 'Company', value: (row) => row.opportunity?.company?.name },
    { header: 'Type', value: (row) => row.opportunity?.type },
    { header: 'Status', value: (row) => row.status },
    { header: 'Skill match', value: (row) => row.skillMatch?.percentage },
    { header: 'Applied on', value: (row) => row.createdAt?.toISOString() },
    { header: 'Remarks', value: (row) => row.remarks },
  ]);
  return csv;
}

module.exports = { apply, listMine, getMine, listAdmin, updateStatus, bulkShortlist, exportCsv };
