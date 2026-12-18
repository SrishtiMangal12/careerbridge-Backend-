const Company = require('../models/Company');
const Opportunity = require('../models/Opportunity');
const Application = require('../models/Application');
const PlacementDrive = require('../models/PlacementDrive');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const EmailLog = require('../models/EmailLog');
const { AppError } = require('../utils/errors');
const { uniqueSkills } = require('../utils/skills');
const { evaluateEligibility, buildSkillMatch } = require('./eligibilityService');
const { notifyUser } = require('./notificationService');
const { opportunityEmail, reminderEmail } = require('../templates/emails');
const { removeStoredFile } = require('../middleware/upload');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function clientUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

function cleanNumber(value) {
  if (value === '' || value == null) return undefined;
  return Number(value);
}

function normalizeOpportunity(payload) {
  return {
    company: payload.company,
    title: payload.title?.trim(),
    description: payload.description?.trim() || '',
    type: payload.type,
    location: payload.location?.trim() || '',
    workMode: payload.workMode || 'onsite',
    packageCTC: payload.type === 'internship' ? null : cleanNumber(payload.packageCTC) ?? null,
    stipend: payload.type === 'placement' ? null : cleanNumber(payload.stipend) ?? null,
    requiredSkills: uniqueSkills(payload.requiredSkills || []),
    eligibleCourses: payload.eligibleCourses || [],
    eligibleBranches: payload.eligibleBranches || [],
    maxActiveBacklogs: payload.maxActiveBacklogs == null || payload.maxActiveBacklogs === ''
      ? null
      : Number(payload.maxActiveBacklogs),
    graduationYears: (payload.graduationYears || []).map(Number).filter((year) => !Number.isNaN(year)),
    deadline: payload.deadline,
    vacancies: Number(payload.vacancies || 1),
    selectionProcess: payload.selectionProcess?.trim() || '',
    additionalCriteria: payload.additionalCriteria?.trim() || '',
    status: payload.status || 'draft',
  };
}

async function buildFilter(query, { includeDrafts = false } = {}) {
  const filter = {};
  const and = [];
  if (query.status) filter.status = query.status;
  else if (!includeDrafts) filter.status = 'published';
  if (query.type) filter.type = query.type;
  if (query.company) filter.company = query.company;
  if (query.workMode) filter.workMode = query.workMode;
  if (query.skill) filter.requiredSkills = uniqueSkills([query.skill])[0];
  if (query.branch) {
    and.push({ $or: [{ eligibleBranches: query.branch }, { eligibleBranches: { $size: 0 } }] });
  }
  if (query.course) {
    and.push({ $or: [{ eligibleCourses: query.course }, { eligibleCourses: { $size: 0 } }] });
  }
  if (query.deadline === 'open') filter.deadline = { ...(filter.deadline || {}), $gte: new Date() };
  if (query.deadlineWithin) {
    const days = Number(query.deadlineWithin);
    filter.deadline = {
      $gte: new Date(),
      $lte: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    };
  }
  if (query.minPay != null || query.maxPay != null) {
    const range = {};
    if (query.minPay != null && query.minPay !== '') range.$gte = Number(query.minPay);
    if (query.maxPay != null && query.maxPay !== '') range.$lte = Number(query.maxPay);
    and.push({ $or: [{ type: 'placement', packageCTC: range }, { type: 'internship', stipend: range }] });
  }
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    const companies = await Company.find({ name: regex }).select('_id');
    and.push({
      $or: [
        { title: regex },
        { description: regex },
        { location: regex },
        { company: { $in: companies.map((company) => company._id) } },
      ],
    });
  }
  if (and.length) filter.$and = and;
  return filter;
}

function sortFromQuery(sort) {
  if (sort === 'package') return { packageCTC: -1, stipend: -1 };
  if (sort === 'newest') return { createdAt: -1 };
  return { deadline: 1 };
}

async function decorateForStudent(opportunity, user, profile, appliedSet) {
  const alreadyApplied = appliedSet.has(String(opportunity._id));
  const eligibility = evaluateEligibility({ user, profile, opportunity, alreadyApplied });
  if (!profile?.resume?.storedName) {
    eligibility.eligible = false;
    eligibility.reasons.push('Upload a resume before applying.');
  }
  const skillMatch = buildSkillMatch(profile, opportunity);
  return {
    ...opportunity.toObject(),
    eligibility,
    skillMatch,
    hasApplied: alreadyApplied,
  };
}

async function listPublic(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 9);
  const filter = await buildFilter(query);
  const [items, total] = await Promise.all([
    Opportunity.find(filter).populate('company').sort(sortFromQuery(query.sort)).skip((page - 1) * limit).limit(limit),
    Opportunity.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function getPublic(id) {
  const opportunity = await Opportunity.findOne({ _id: id, status: { $in: ['published', 'closed'] } }).populate('company');
  if (!opportunity) throw new AppError('Opportunity not found.', 404);
  return opportunity;
}

async function listForStudent(user, query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 9);
  const profile = await StudentProfile.findOne({ user: user._id });
  const filter = await buildFilter({ ...query, status: query.includeClosed === 'true' ? undefined : 'published' });
  if (query.includeClosed === 'true') filter.status = { $in: ['published', 'closed'] };

  if (query.sort === 'match') {
    const all = await Opportunity.find(filter).populate('company').limit(300);
    const applied = await Application.find({ student: user._id, opportunity: { $in: all.map((item) => item._id) } }).select('opportunity');
    const appliedSet = new Set(applied.map((item) => String(item.opportunity)));
    let decorated = await Promise.all(all.map((item) => decorateForStudent(item, user, profile, appliedSet)));
    if (query.eligibleOnly === 'true') decorated = decorated.filter((item) => item.eligibility.eligible);
    decorated.sort((a, b) => b.skillMatch.percentage - a.skillMatch.percentage);
    const total = decorated.length;
    return {
      items: decorated.slice((page - 1) * limit, page * limit),
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  const [rows, total] = await Promise.all([
    Opportunity.find(filter).populate('company').sort(sortFromQuery(query.sort)).skip((page - 1) * limit).limit(limit),
    Opportunity.countDocuments(filter),
  ]);
  const applied = await Application.find({ student: user._id, opportunity: { $in: rows.map((item) => item._id) } }).select('opportunity');
  const appliedSet = new Set(applied.map((item) => String(item.opportunity)));
  const items = await Promise.all(rows.map((item) => decorateForStudent(item, user, profile, appliedSet)));
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function getForStudent(user, id) {
  const opportunity = await Opportunity.findById(id).populate('company');
  if (!opportunity || opportunity.status === 'draft') throw new AppError('Opportunity not found.', 404);
  const profile = await StudentProfile.findOne({ user: user._id });
  const existing = await Application.findOne({ student: user._id, opportunity: id }).select('_id');
  const appliedSet = new Set(existing ? [String(id)] : []);
  return decorateForStudent(opportunity, user, profile, appliedSet);
}

async function recommendedForStudent(user, query) {
  return listForStudent(user, { ...query, sort: 'match', deadline: 'open', limit: query.limit || 12 });
}

async function notifyEligibleStudents(opportunity) {
  const populated = await Opportunity.findById(opportunity._id).populate('company');
  const students = await User.find({ role: 'student', isActive: true });
  const profiles = await StudentProfile.find({ user: { $in: students.map((student) => student._id) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  for (const student of students) {
    const profile = profileMap.get(String(student._id));
    const decision = evaluateEligibility({ user: student, profile, opportunity: populated, alreadyApplied: false });
    if (!decision.eligible) continue;
    const existing = await EmailLog.findOne({ user: student._id, opportunity: populated._id, type: 'new_opportunity', status: 'sent' });
    if (existing) continue;
    const deadline = new Date(populated.deadline).toLocaleString('en-IN');
    const message = opportunityEmail({
      name: student.name,
      title: populated.title,
      company: populated.company?.name || 'the company',
      deadline,
      link: `${clientUrl()}/student/opportunities/${populated._id}`,
    });
    await notifyUser({
      user: student,
      title: 'New opportunity published',
      message: `${populated.title} at ${populated.company?.name || 'a company'} is open for applications.`,
      type: 'opportunity',
      link: `/student/opportunities/${populated._id}`,
      email: {
        to: student.email,
        ...message,
        pref: student.notificationPrefs?.emailOpportunities !== false,
        log: { type: 'new_opportunity', opportunity: populated._id },
      },
    });
  }
}

async function createOpportunity(payload, actor) {
  const company = await Company.findById(payload.company);
  if (!company) throw new AppError('Select a valid company.', 400);
  const opportunity = await Opportunity.create({ ...normalizeOpportunity(payload), createdBy: actor._id });
  if (opportunity.status === 'published') {
    if (process.env.NODE_ENV === 'test') await notifyEligibleStudents(opportunity);
    else setImmediate(() => notifyEligibleStudents(opportunity).catch((error) => console.error('[notify]', error.message)));
  }
  return Opportunity.findById(opportunity._id).populate('company');
}

async function updateOpportunity(id, payload) {
  const existing = await Opportunity.findById(id);
  if (!existing) throw new AppError('Opportunity not found.', 404);
  const next = normalizeOpportunity({ ...existing.toObject(), ...payload, company: payload.company || existing.company });
  const wasPublished = existing.status === 'published';
  Object.assign(existing, next);
  await existing.save();
  if (!wasPublished && existing.status === 'published') {
    if (process.env.NODE_ENV === 'test') await notifyEligibleStudents(existing);
    else setImmediate(() => notifyEligibleStudents(existing).catch((error) => console.error('[notify]', error.message)));
  }
  return Opportunity.findById(existing._id).populate('company');
}

async function setOpportunityStatus(id, status) {
  const existing = await Opportunity.findById(id);
  if (!existing) throw new AppError('Opportunity not found.', 404);
  return updateOpportunity(id, { status });
}

async function deleteOpportunity(id) {
  const applications = await Application.countDocuments({ opportunity: id });
  if (applications > 0) {
    throw new AppError('This opportunity has applications. Close it instead of deleting it.', 400);
  }
  const opportunity = await Opportunity.findByIdAndDelete(id);
  if (!opportunity) throw new AppError('Opportunity not found.', 404);
  await PlacementDrive.updateMany({}, { $pull: { opportunities: id } });
}

async function listAdmin(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const filter = await buildFilter(query, { includeDrafts: !query.status });
  if (!query.status) delete filter.status;
  const [items, total] = await Promise.all([
    Opportunity.find(filter).populate('company').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Opportunity.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function createCompany(payload, actor, file) {
  const nameNormalized = payload.name.trim().replace(/\s+/g, ' ').toLowerCase();
  const existing = await Company.findOne({ nameNormalized });
  if (existing) throw new AppError('A company with this name already exists.', 409);
  return Company.create({
    ...payload,
    logo: file ? `/uploads/images/${file.filename}` : payload.logo || '',
    createdBy: actor._id,
  });
}

async function getCompany(id) {
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found.', 404);
  return company;
}

async function updateCompany(id, payload, file) {
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found.', 404);
  if (file) {
    if (company.logo) removeStoredFile('images', pathBasename(company.logo));
    company.logo = `/uploads/images/${file.filename}`;
  }
  ['name', 'category', 'industry', 'website', 'description', 'location', 'contactName', 'contactEmail', 'contactPhone'].forEach((field) => {
    if (payload[field] != null) company[field] = payload[field];
  });
  if (payload.name != null) {
    const nameNormalized = payload.name.trim().replace(/\s+/g, ' ').toLowerCase();
    const duplicate = await Company.findOne({ nameNormalized, _id: { $ne: company._id } });
    if (duplicate) throw new AppError('A company with this name already exists.', 409);
  }
  await company.save();
  return company;
}

function pathBasename(value) {
  return String(value || '').split('/').pop();
}

async function deleteCompany(id) {
  const inUse = await Opportunity.countDocuments({ company: id });
  if (inUse) throw new AppError('Reassign or remove this company\'s opportunities before deleting it.', 400);
  const drive = await PlacementDrive.countDocuments({ company: id });
  if (drive) throw new AppError('This company is linked to a placement drive.', 400);
  const company = await Company.findByIdAndDelete(id);
  if (!company) throw new AppError('Company not found.', 404);
  if (company.logo) removeStoredFile('images', pathBasename(company.logo));
}

async function listCompanies(query = {}) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  const filter = {};
  if (query.q) filter.name = new RegExp(escapeRegex(query.q), 'i');
  if (query.category) filter.category = query.category;
  const [items, total] = await Promise.all([
    Company.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit),
    Company.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function listDrives(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  const items = await PlacementDrive.find(filter).populate('company').populate('opportunities').sort({ startDate: -1 });
  return items;
}

async function createDrive(payload, actor) {
  if (new Date(payload.endDate) < new Date(payload.startDate)) {
    throw new AppError('The drive end date must be after the start date.', 400);
  }
  return PlacementDrive.create({ ...payload, createdBy: actor._id });
}

async function updateDrive(id, payload) {
  const drive = await PlacementDrive.findByIdAndUpdate(id, payload, { new: true, runValidators: true })
    .populate('company')
    .populate('opportunities');
  if (!drive) throw new AppError('Placement drive not found.', 404);
  return drive;
}

async function deleteDrive(id) {
  const drive = await PlacementDrive.findByIdAndDelete(id);
  if (!drive) throw new AppError('Placement drive not found.', 404);
}

async function sendDeadlineReminders() {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const opportunities = await Opportunity.find({
    status: 'published',
    deadline: { $gt: now, $lte: soon },
  }).populate('company');
  const students = await User.find({ role: 'student', isActive: true });
  const profiles = await StudentProfile.find({ user: { $in: students.map((student) => student._id) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  let sent = 0;
  for (const opportunity of opportunities) {
    for (const student of students) {
      const existing = await EmailLog.findOne({
        user: student._id,
        opportunity: opportunity._id,
        type: 'deadline_reminder',
      });
      if (existing) continue;
      const applied = await Application.exists({ student: student._id, opportunity: opportunity._id });
      if (applied) continue;
      const decision = evaluateEligibility({
        user: student,
        profile: profileMap.get(String(student._id)),
        opportunity,
        alreadyApplied: false,
      });
      if (!decision.eligible) continue;
      const deadline = new Date(opportunity.deadline).toLocaleString('en-IN');
      const message = reminderEmail({
        name: student.name,
        title: opportunity.title,
        company: opportunity.company?.name || 'the company',
        deadline,
        link: `${clientUrl()}/student/opportunities/${opportunity._id}`,
      });
      await notifyUser({
        user: student,
        dedupeKey: `deadline:${opportunity._id}:${student._id}`,
        title: 'Deadline in 24 hours',
        message: `${opportunity.title} closes soon. Apply before ${deadline}.`,
        type: 'reminder',
        link: `/student/opportunities/${opportunity._id}`,
        email: {
          to: student.email,
          ...message,
          pref: student.notificationPrefs?.emailReminders !== false,
          log: { type: 'deadline_reminder', opportunity: opportunity._id },
        },
      });
      sent += 1;
    }
  }
  return { sent };
}

async function closeExpiredOpportunities() {
  const result = await Opportunity.updateMany(
    { status: 'published', deadline: { $lt: new Date() } },
    { status: 'closed' }
  );
  return { closed: result.modifiedCount };
}

module.exports = {
  listPublic,
  getPublic,
  listForStudent,
  getForStudent,
  recommendedForStudent,
  createOpportunity,
  updateOpportunity,
  setOpportunityStatus,
  deleteOpportunity,
  listAdmin,
  createCompany,
  updateCompany,
  deleteCompany,
  listCompanies,
  getCompany,
  listDrives,
  createDrive,
  updateDrive,
  deleteDrive,
  sendDeadlineReminders,
  closeExpiredOpportunities,
  notifyEligibleStudents,
};
