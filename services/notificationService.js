const Notification = require('../models/Notification');
const EmailLog = require('../models/EmailLog');
const { sendMail } = require('./emailService');

async function notifyUser({ user, title, message, type = 'system', link = '', email, dedupeKey }) {
  const notificationData = { user: user._id || user, title, message, type, link };
  const notification = dedupeKey
    ? await Notification.findOneAndUpdate(
      { dedupeKey },
      { $setOnInsert: { ...notificationData, dedupeKey } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
    : await Notification.create(notificationData);
  let emailResult = null;
  if (email && email.to && email.subject) {
    const allowed = email.pref == null || email.pref === true;
    if (allowed) {
      emailResult = await sendMail({ to: email.to, subject: email.subject, html: email.html });
    } else {
      emailResult = { status: 'skipped', error: 'User turned off this email category.' };
    }
    if (email.log) {
      await EmailLog.findOneAndUpdate(
        { user: user._id || user, opportunity: email.log.opportunity || undefined, type: email.log.type },
        {
          user: user._id || user,
          opportunity: email.log.opportunity,
          type: email.log.type,
          status: emailResult.status,
          error: emailResult.error || '',
          subject: email.subject,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }
  }
  return { notification, emailResult };
}

async function listForUser(userId, { page = 1, limit = 10, unread }) {
  const filter = { user: userId };
  if (unread === 'true' || unread === true) filter.isRead = false;
  const skip = (page - 1) * limit;
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: userId, isRead: false }),
  ]);
  return {
    items,
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    unreadCount,
  };
}

async function markRead(userId, id) {
  const item = await Notification.findOneAndUpdate(
    { _id: id, user: userId },
    { isRead: true },
    { new: true }
  );
  return item;
}

async function markAllRead(userId) {
  await Notification.updateMany({ user: userId, isRead: false }, { isRead: true });
}

module.exports = { notifyUser, listForUser, markRead, markAllRead };
