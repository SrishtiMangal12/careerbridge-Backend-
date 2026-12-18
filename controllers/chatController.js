const { reply } = require('../services/chatService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

module.exports = {
  reply: asyncHandler(async (req, res) => send(res, await reply(req.validated.body.message), 'Reply generated.')),
};