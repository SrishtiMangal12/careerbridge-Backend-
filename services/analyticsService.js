const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const Company = require('../models/Company');
const Opportunity = require('../models/Opportunity');
const Application = require('../models/Application');
const PlacementDrive = require('../models/PlacementDrive');
const { profileCompletion } = require('../utils/profileCompletion');
const { toCsv } = require('../utils/csv');

const PLACEMENT_DEFINITION = 'A student is placed when they have at least one Selected application for a placement opportunity. The percentage is placed students divided by active students.';

async function overview() {
  const [students, companies, opportunities, applications, drives] = await Promise.all([
    User.find({ role: 'student', isActive: true }).select('name email'),
    Company.countDocuments(),
    Opportunity.countDocuments(),
    Application.countDocuments(),
    PlacementDrive.countDocuments({ status: 'active' }),
  ]);
  const profiles = await StudentProfile.find({ user: { $in: students.map((student) => student._id) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  const activeStudentIds = new Set(students.map((student) => String(student._id)));
  const selected = await Application.find({ status: 'Selected' }).populate('opportunity', 'type company title');
  const placedIds = new Set(
    selected
      .filter((application) => application.opportunity?.type === 'placement' && activeStudentIds.has(String(application.student)))
      .map((application) => String(application.student))
  );
  const placed = placedIds.size;
  const totalStudents = students.length;
  const branchMap = new Map();
  for (const student of students) {
    const branch = profileMap.get(String(student._id))?.branch || 'Not set';
    if (!branchMap.has(branch)) branchMap.set(branch, { branch, students: 0, placed: 0 });
    const row = branchMap.get(branch);
    row.students += 1;
    if (placedIds.has(String(student._id))) row.placed += 1;
  }
  const branchWise = [...branchMap.values()].map((row) => ({
    ...row,
    percentage: row.students ? Math.round((row.placed / row.students) * 100) : 0,
  }));
  const companyMap = new Map();
  for (const application of selected.filter((item) => item.opportunity?.type === 'placement' && activeStudentIds.has(String(item.student)))) {
    const companyId = String(application.opportunity?.company || 'unknown');
    if (!companyMap.has(companyId)) companyMap.set(companyId, { companyId, selected: 0 });
    companyMap.get(companyId).selected += 1;
  }
  const companyDocs = await Company.find({ _id: { $in: [...companyMap.keys()].filter((id) => id !== 'unknown') } }).select('name');
  const companyName = new Map(companyDocs.map((company) => [String(company._id), company.name]));
  const companyWise = [...companyMap.values()].map((row) => ({
    company: companyName.get(row.companyId) || 'Company',
    selected: row.selected,
  }));
  const statuses = ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'];
  const statusDistribution = [];
  for (const status of statuses) {
    statusDistribution.push({ status, count: await Application.countDocuments({ status }) });
  }
  const typeComparison = [];
  for (const type of ['placement', 'internship']) {
    const ids = await Opportunity.find({ type }).select('_id');
    const idList = ids.map((item) => item._id);
    typeComparison.push({
      type,
      opportunities: ids.length,
      applications: await Application.countDocuments({ opportunity: { $in: idList } }),
      selected: await Application.countDocuments({ opportunity: { $in: idList }, status: 'Selected' }),
    });
  }
  const opportunityStats = await Opportunity.find().populate('company', 'name').sort({ createdAt: -1 }).limit(8);
  const opportunityRows = [];
  for (const opportunity of opportunityStats) {
    opportunityRows.push({
      title: opportunity.title,
      company: opportunity.company?.name || '',
      status: opportunity.status,
      type: opportunity.type,
      vacancies: opportunity.vacancies,
      applications: await Application.countDocuments({ opportunity: opportunity._id }),
    });
  }
  const activeOpportunities = await Opportunity.countDocuments({ status: 'published', deadline: { $gte: new Date() } });
  return {
    definition: PLACEMENT_DEFINITION,
    totals: {
      students: totalStudents,
      placed,
      unplaced: totalStudents - placed,
      placementPercentage: totalStudents ? Math.round((placed / totalStudents) * 100) : 0,
      companies,
      opportunities,
      applications,
      activeDrives: drives,
      activeOpportunities,
      shortlisted: await Application.countDocuments({ status: 'Shortlisted' }),
      selected: await Application.countDocuments({ status: 'Selected' }),
    },
    branchWise,
    companyWise,
    statusDistribution,
    typeComparison,
    opportunityStats: opportunityRows,
  };
}

async function adminDashboard() {
  const stats = await overview();
  const recentApplications = await Application.find()
    .populate('student', 'name email')
    .populate({ path: 'opportunity', populate: { path: 'company', select: 'name' } })
    .sort({ createdAt: -1 })
    .limit(6);
  const drives = await PlacementDrive.find({ status: 'active' }).populate('company', 'name').limit(5);
  return { ...stats, recentApplications, drives };
}

async function studentDashboard(user) {
  const profile = await StudentProfile.findOne({ user: user._id });
  const applications = await Application.find({ student: user._id }).populate({ path: 'opportunity', populate: 'company' });
  const count = (status) => applications.filter((item) => item.status === status).length;
  const { recommendedForStudent } = require('./opportunityService');
  const recommended = await recommendedForStudent(user, { limit: 4, page: 1 });
  const deadlines = await Opportunity.find({ status: 'published', deadline: { $gte: new Date() } })
    .populate('company', 'name')
    .sort({ deadline: 1 })
    .limit(5);
  const Notification = require('../models/Notification');
  const notifications = await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(5);
  return {
    completion: profileCompletion(user, profile),
    counts: {
      applications: applications.length,
      shortlisted: count('Shortlisted'),
      interview: count('Interview'),
      selected: count('Selected'),
      recommended: recommended.total,
    },
    recommended: recommended.items,
    recentApplications: applications.sort((a, b) => b.createdAt - a.createdAt).slice(0, 5),
    deadlines,
    notifications,
  };
}

async function listStudents(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const filter = { role: 'student' };
  if (query.active === 'true') filter.isActive = true;
  if (query.active === 'false') filter.isActive = false;
  if (query.q) {
    const regex = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }
  let userIds;
  if (query.branch || query.course || query.year) {
    const profileFilter = {};
    if (query.branch) profileFilter.branch = query.branch;
    if (query.course) profileFilter.course = query.course;
    if (query.year) profileFilter.graduationYear = Number(query.year);
    const profiles = await StudentProfile.find(profileFilter).select('user');
    userIds = profiles.map((profile) => profile.user);
    filter._id = { $in: userIds };
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  const profiles = await StudentProfile.find({ user: { $in: users.map((user) => user._id) } });
  const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
  const items = users.map((user) => {
    const profile = profileMap.get(String(user._id));
    return {
      ...user.toSafeObject(),
      college: profile?.college || '',
      branch: profile?.branch || '',
      course: profile?.course || '',
      graduationYear: profile?.graduationYear,
      activeBacklogs: profile?.activeBacklogs,
      enrollmentNumber: profile?.enrollmentNumber || '',
      completion: profileCompletion(user, profile).percentage,
    };
  });
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function getStudent(id) {
  const user = await User.findOne({ _id: id, role: 'student' });
  if (!user) {
    const { AppError } = require('../utils/errors');
    throw new AppError('Student not found.', 404);
  }
  const profile = await StudentProfile.findOne({ user: id });
  const applications = await Application.find({ student: id }).populate({ path: 'opportunity', populate: 'company' });
  return { ...user.toSafeObject(), profile, completion: profileCompletion(user, profile), applications };
}

async function setStudentActive(id, isActive) {
  const user = await User.findOneAndUpdate({ _id: id, role: 'student' }, { isActive }, { new: true });
  if (!user) {
    const { AppError } = require('../utils/errors');
    throw new AppError('Student not found.', 404);
  }
  return user.toSafeObject();
}

async function studentsCsv() {
  const data = await listStudents({ page: 1, limit: 1000 });
  return toCsv(data.items, [
    { header: 'Name', value: (row) => row.name },
    { header: 'Email', value: (row) => row.email },
    { header: 'Phone', value: (row) => row.phone },
    { header: 'Enrollment', value: (row) => row.enrollmentNumber },
    { header: 'College', value: (row) => row.college },
    { header: 'Course', value: (row) => row.course },
    { header: 'Branch', value: (row) => row.branch },
    { header: 'Graduation year', value: (row) => row.graduationYear },
    { header: 'Active backlogs', value: (row) => row.activeBacklogs },
    { header: 'Profile completion', value: (row) => row.completion },
    { header: 'Active', value: (row) => row.isActive },
  ]);
}

async function placementsCsv() {
  const applications = await Application.find({ status: 'Selected' })
    .populate('student', 'name email')
    .populate({ path: 'opportunity', populate: 'company' });
  return toCsv(applications, [
    { header: 'Student', value: (row) => row.student?.name },
    { header: 'Email', value: (row) => row.student?.email },
    { header: 'Company', value: (row) => row.opportunity?.company?.name },
    { header: 'Opportunity', value: (row) => row.opportunity?.title },
    { header: 'Type', value: (row) => row.opportunity?.type },
    { header: 'Status', value: (row) => row.status },
  ]);
}

module.exports = {
  overview,
  adminDashboard,
  studentDashboard,
  listStudents,
  getStudent,
  setStudentActive,
  studentsCsv,
  placementsCsv,
  PLACEMENT_DEFINITION,
};
