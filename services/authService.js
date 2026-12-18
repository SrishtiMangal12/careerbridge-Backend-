const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const { AppError } = require('../utils/errors');
const { createRawToken, hashToken, signAccessToken } = require('../utils/tokens');
const { sendMail } = require('./emailService');
const { resetEmail } = require('../templates/emails');

function clientUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

async function register({ name, email, password, phone }) {
  const normalized = String(email).toLowerCase().trim();
  if (process.env.ADMIN_EMAIL && normalized === process.env.ADMIN_EMAIL.toLowerCase()) {
    throw new AppError('This email cannot be used for student registration.', 400);
  }
  const existing = await User.findOne({ email: normalized });
  if (existing) throw new AppError('An account with this email already exists.', 409);
  const user = await User.create({
    name: name.trim(),
    email: normalized,
    password,
    phone: phone || '',
    role: 'student',
    isEmailVerified: true,
  });
  await StudentProfile.create({ user: user._id });
  return { user: user.toSafeObject(), token: signAccessToken(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (!user) throw new AppError('Invalid email or password.', 401);
  const matches = await user.comparePassword(password);
  if (!matches) throw new AppError('Invalid email or password.', 401);
  if (!user.isActive) throw new AppError('This account is disabled.', 403);
  user.lastLoginAt = new Date();
  await user.save();
  return { user: user.toSafeObject(), token: signAccessToken(user) };
}

async function forgotPassword(email) {
  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+resetPasswordHash');
  if (!user || !user.isActive) return;
  const { token, hash } = createRawToken();
  user.resetPasswordHash = hash;
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  const link = `${clientUrl()}/reset-password/${token}`;
  const message = resetEmail({ name: user.name, link });
  await sendMail({ to: user.email, ...message });
}

async function resetPassword({ token, password }) {
  const user = await User.findOne({
    resetPasswordHash: hashToken(token),
    resetPasswordExpires: { $gt: new Date() },
  }).select('+password +resetPasswordHash +resetPasswordExpires');
  if (!user) throw new AppError('This reset link is invalid or has expired.', 400);
  user.password = password;
  user.resetPasswordHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+password');
  if (!user) throw new AppError('Account not found.', 404);
  const matches = await user.comparePassword(currentPassword);
  if (!matches) throw new AppError('The current password is incorrect.', 400);
  user.password = newPassword;
  await user.save();
}

async function updatePreferences(userId, prefs) {
  const user = await User.findById(userId);
  if (!user) throw new AppError('Account not found.', 404);
  user.notificationPrefs = { ...user.notificationPrefs.toObject(), ...prefs };
  await user.save();
  return user.toSafeObject();
}

async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  const existing = await User.findOne({ role: 'admin' });
  if (existing) return;
  await User.create({
    name: process.env.ADMIN_NAME || 'Placement Office',
    email,
    password,
    role: 'admin',
    isActive: true,
  });
  console.log('Placement officer account initialized.');
}

module.exports = {
  register,
  login,
  forgotPassword,
  resetPassword,
  changePassword,
  updatePreferences,
  ensureAdmin,
};
