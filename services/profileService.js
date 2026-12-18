const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const { AppError } = require('../utils/errors');
const { uniqueSkills, extractSkillsFromText } = require('../utils/skills');
const { profileCompletion } = require('../utils/profileCompletion');
const { removeStoredFile } = require('../middleware/upload');

function isHttpUrl(value) {
  if (!value) return true;
  return /^https?:\/\/.+/i.test(value);
}

async function getOwnedProfile(userId) {
  const user = await User.findById(userId);
  if (!user || user.role !== 'student') throw new AppError('Student profile not found.', 404);
  let profile = await StudentProfile.findOne({ user: userId });
  if (!profile) profile = await StudentProfile.create({ user: userId });
  return { user, profile };
}

function presentProfile(user, profile) {
  return {
    user: user.toSafeObject(),
    profile,
    completion: profileCompletion(user, profile),
  };
}

async function getProfile(userId) {
  const { user, profile } = await getOwnedProfile(userId);
  return presentProfile(user, profile);
}

async function updateProfile(userId, payload) {
  const { user, profile } = await getOwnedProfile(userId);
  if (payload.user || payload.role || payload.email) {
    // Identity and role are never taken from the client payload.
  }
  if (payload.name) user.name = payload.name.trim();
  if (payload.phone != null) user.phone = String(payload.phone).trim();
  await user.save();

  const fields = [
    'enrollmentNumber', 'college', 'course', 'branch', 'semester', 'graduationYear',
    'activeBacklogs', 'totalBacklogs', 'linkedin', 'github', 'portfolio',
  ];
  for (const field of fields) {
    if (payload[field] !== undefined) profile[field] = payload[field] === '' ? undefined : payload[field];
  }
  for (const link of ['linkedin', 'github', 'portfolio']) {
    if (payload[link] && !isHttpUrl(payload[link])) {
      throw new AppError(`${link} must be an http or https URL.`, 400);
    }
  }
  if (profile.activeBacklogs != null && profile.totalBacklogs != null && profile.totalBacklogs < profile.activeBacklogs) {
    throw new AppError('Total backlogs cannot be lower than active backlogs.', 400);
  }
  if (payload.technicalSkills) {
    profile.technicalSkills = uniqueSkills(payload.technicalSkills);
    profile.skillsConfirmedAt = new Date();
  }
  if (payload.softSkills) profile.softSkills = uniqueSkills(payload.softSkills);
  if (payload.projects) profile.projects = payload.projects;
  if (payload.certifications) profile.certifications = payload.certifications;
  await profile.save();
  return presentProfile(user, profile);
}

async function savePhoto(userId, file) {
  const { user, profile } = await getOwnedProfile(userId);
  if (user.profilePhoto) {
    const previous = path.basename(user.profilePhoto);
    removeStoredFile('images', previous);
  }
  user.profilePhoto = `/uploads/images/${file.filename}`;
  await user.save();
  return presentProfile(user, profile);
}

async function saveResume(userId, file) {
  const { user, profile } = await getOwnedProfile(userId);
  if (profile.resume?.storedName) removeStoredFile('resumes', profile.resume.storedName);
  profile.resume = {
    originalName: file.originalname,
    storedName: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    uploadedAt: new Date(),
  };
  await profile.save();
  return presentProfile(user, profile);
}

async function deleteResume(userId) {
  const { user, profile } = await getOwnedProfile(userId);
  if (profile.resume?.storedName) removeStoredFile('resumes', profile.resume.storedName);
  profile.resume = undefined;
  profile.pendingSkillSuggestions = [];
  await profile.save();
  return presentProfile(user, profile);
}

async function readResumeText(filePath, mimeType) {
  const buffer = fs.readFileSync(filePath);
  if (mimeType === 'application/pdf' || filePath.toLowerCase().endsWith('.pdf')) {
    const pdfParse = require('pdf-parse');
    const parsed = await pdfParse(buffer);
    return parsed.text || '';
  }
  const mammoth = require('mammoth');
  const parsed = await mammoth.extractRawText({ buffer });
  return parsed.value || '';
}

async function extractResumeSkills(userId) {
  const { user, profile } = await getOwnedProfile(userId);
  if (!profile.resume?.storedName) throw new AppError('Upload a resume before extracting skills.', 400);
  const filePath = path.join(
    process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(__dirname, '..', 'uploads'),
    'resumes',
    profile.resume.storedName
  );
  if (!fs.existsSync(filePath)) throw new AppError('The resume file could not be found.', 404);
  let text = '';
  try {
    text = await readResumeText(filePath, profile.resume.mimeType);
  } catch (error) {
    throw new AppError('The resume could not be read. Upload a valid PDF or DOCX file.', 400);
  }
  const extracted = extractSkillsFromText(text);
  const saved = new Set((profile.technicalSkills || []).map((skill) => skill.toLowerCase()));
  const suggestions = extracted.filter((skill) => !saved.has(skill.toLowerCase()));
  profile.pendingSkillSuggestions = suggestions;
  await profile.save();
  return {
    extracted,
    suggestions,
    savedSkills: profile.technicalSkills,
    profile: presentProfile(user, profile),
  };
}

async function acceptSkills(userId, skills) {
  const { user, profile } = await getOwnedProfile(userId);
  const accepted = uniqueSkills(skills);
  const allowed = new Set((profile.pendingSkillSuggestions || []).map((skill) => skill.toLowerCase()));
  const picked = accepted.filter((skill) => allowed.has(skill.toLowerCase()));
  profile.technicalSkills = uniqueSkills([...(profile.technicalSkills || []), ...picked]);
  profile.pendingSkillSuggestions = (profile.pendingSkillSuggestions || []).filter(
    (skill) => !picked.some((item) => item.toLowerCase() === skill.toLowerCase())
  );
  profile.skillsConfirmedAt = new Date();
  await profile.save();
  return presentProfile(user, profile);
}

async function dismissSuggestions(userId) {
  const { user, profile } = await getOwnedProfile(userId);
  profile.pendingSkillSuggestions = [];
  await profile.save();
  return presentProfile(user, profile);
}

module.exports = {
  getProfile,
  updateProfile,
  savePhoto,
  saveResume,
  deleteResume,
  extractResumeSkills,
  acceptSkills,
  dismissSuggestions,
  getOwnedProfile,
  presentProfile,
};
