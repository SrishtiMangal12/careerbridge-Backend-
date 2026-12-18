const authService = require('../services/authService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

module.exports = {
  register: asyncHandler(async (req, res) => send(res, await authService.register(req.validated.body), 'Account created.', 201)),
  login: asyncHandler(async (req, res) => send(res, await authService.login(req.validated.body), 'Signed in.')),
  forgotPassword: asyncHandler(async (req, res) => {
    await authService.forgotPassword(req.validated.body.email);
    return send(res, null, 'If the account exists, password reset instructions have been sent.');
  }),
  resetPassword: asyncHandler(async (req, res) => {
    await authService.resetPassword(req.validated.body);
    return send(res, null, 'Password updated.');
  }),
  me: asyncHandler(async (req, res) => send(res, req.user.toSafeObject(), 'Account loaded.')),
  changePassword: asyncHandler(async (req, res) => {
    await authService.changePassword(req.user._id, req.validated.body);
    return send(res, null, 'Password updated.');
  }),
  preferences: asyncHandler(async (req, res) => send(
    res,
    await authService.updatePreferences(req.user._id, req.validated.body),
    'Notification preferences updated.'
  )),
};