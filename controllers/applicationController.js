const service = require('../services/applicationService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

function sendCsv(res, content, filename) {
  return res.status(200).type('text/csv').attachment(filename).send(content);
}

module.exports = {
  apply: asyncHandler(async (req, res) => send(res, await service.apply(req.user, req.validated.body.opportunityId), 'Application submitted.', 201)),
  mine: asyncHandler(async (req, res) => send(res, await service.listMine(req.user._id), 'Applications loaded.')),
  mineGet: asyncHandler(async (req, res) => send(res, await service.getMine(req.user._id, req.validated.params.id), 'Application loaded.')),
  adminList: asyncHandler(async (req, res) => send(res, await service.listAdmin(req.validated.query), 'Applications loaded.')),
  updateStatus: asyncHandler(async (req, res) => send(
    res,
    await service.updateStatus(req.validated.params.id, req.user, req.validated.body),
    'Application status updated.'
  )),
  bulkShortlist: asyncHandler(async (req, res) => send(
    res,
    await service.bulkShortlist(req.validated.body.ids, req.user, req.validated.body.remarks),
    'Bulk shortlisting completed.'
  )),
  exportCsv: asyncHandler(async (req, res) => sendCsv(res, await service.exportCsv(req.validated.query), 'applications.csv')),
};