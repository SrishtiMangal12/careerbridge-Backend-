const service = require('../services/notificationService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

module.exports = {
  list: asyncHandler(async (req, res) => send(res, await service.listForUser(req.user._id, req.validated.query), 'Notifications loaded.')),
  read: asyncHandler(async (req, res, next) => {
    const notification = await service.markRead(req.user._id, req.validated.params.id);
    if (!notification) return next(Object.assign(new Error('Notification not found.'), { statusCode: 404 }));
    return send(res, notification, 'Notification marked as read.');
  }),
  readAll: asyncHandler(async (req, res) => {
    await service.markAllRead(req.user._id);
    return send(res, null, 'Notifications marked as read.');
  }),
};