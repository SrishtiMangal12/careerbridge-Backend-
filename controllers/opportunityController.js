const service = require('../services/opportunityService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');

module.exports = {
  publicList: asyncHandler(async (req, res) => send(res, await service.listPublic(req.validated.query), 'Opportunities loaded.')),
  publicGet: asyncHandler(async (req, res) => send(res, await service.getPublic(req.validated.params.id), 'Opportunity loaded.')),
  studentList: asyncHandler(async (req, res) => send(res, await service.listForStudent(req.user, req.validated.query), 'Opportunities loaded.')),
  recommended: asyncHandler(async (req, res) => send(res, await service.recommendedForStudent(req.user, req.validated.query), 'Recommendations loaded.')),
  studentGet: asyncHandler(async (req, res) => send(res, await service.getForStudent(req.user, req.validated.params.id), 'Opportunity loaded.')),
  adminList: asyncHandler(async (req, res) => send(res, await service.listAdmin(req.validated.query), 'Opportunities loaded.')),
  create: asyncHandler(async (req, res) => send(res, await service.createOpportunity(req.validated.body, req.user), 'Opportunity created.', 201)),
  update: asyncHandler(async (req, res) => send(res, await service.updateOpportunity(req.validated.params.id, req.validated.body), 'Opportunity updated.')),
  status: asyncHandler(async (req, res) => send(res, await service.setOpportunityStatus(req.validated.params.id, req.validated.body.status), 'Opportunity status updated.')),
  remove: asyncHandler(async (req, res) => {
    await service.deleteOpportunity(req.validated.params.id);
    return send(res, null, 'Opportunity deleted.');
  }),
  companies: asyncHandler(async (req, res) => send(res, await service.listCompanies(req.validated.query), 'Companies loaded.')),
  company: asyncHandler(async (req, res) => send(res, await service.getCompany(req.validated.params.id), 'Company loaded.')),
  createCompany: asyncHandler(async (req, res) => send(
    res,
    await service.createCompany(req.validated.body, req.user, req.file),
    'Company created.',
    201
  )),
  updateCompany: asyncHandler(async (req, res) => send(
    res,
    await service.updateCompany(req.validated.params.id, req.validated.body, req.file),
    'Company updated.'
  )),
  removeCompany: asyncHandler(async (req, res) => {
    await service.deleteCompany(req.validated.params.id);
    return send(res, null, 'Company deleted.');
  }),
  drives: asyncHandler(async (req, res) => send(res, await service.listDrives(req.validated.query), 'Placement drives loaded.')),
  createDrive: asyncHandler(async (req, res) => send(res, await service.createDrive(req.validated.body, req.user), 'Placement drive created.', 201)),
  updateDrive: asyncHandler(async (req, res) => send(res, await service.updateDrive(req.validated.params.id, req.validated.body), 'Placement drive updated.')),
  removeDrive: asyncHandler(async (req, res) => {
    await service.deleteDrive(req.validated.params.id);
    return send(res, null, 'Placement drive deleted.');
  }),
};