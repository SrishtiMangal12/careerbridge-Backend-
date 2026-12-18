const service = require('../services/mockInterviewService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

module.exports = {
  list: asyncHandler(async (req, res) => send(res, await service.listForStudent(req.user._id), 'Mock interview questions loaded.')),
  setCompleted: asyncHandler(async (req, res) => send(
    res,
    await service.setCompleted(req.user._id, req.validated.params.id, req.validated.body.completed),
    'Interview practice progress updated.'
  )),
};
