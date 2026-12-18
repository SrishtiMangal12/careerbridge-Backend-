const service = require('../services/analyticsService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');
const { AppError } = require('../utils/errors');

function sendCsv(res, content, filename) {
  return res.status(200).type('text/csv').attachment(filename).send(content);
}

module.exports = {
  overview: asyncHandler(async (req, res) => send(res, await service.overview(), 'Analytics loaded.')),
  dashboard: asyncHandler(async (req, res) => send(
    res,
    req.user.role === 'admin' ? await service.adminDashboard() : await service.studentDashboard(req.user),
    'Dashboard loaded.'
  )),
  students: asyncHandler(async (req, res) => send(res, await service.listStudents(req.validated.query), 'Students loaded.')),
  student: asyncHandler(async (req, res) => send(res, await service.getStudent(req.validated.params.id), 'Student loaded.')),
  setStudentActive: asyncHandler(async (req, res) => {
    const active = req.validated.body.isActive;
    if (typeof active !== 'boolean') throw new AppError('isActive must be true or false.', 400);
    return send(res, await service.setStudentActive(req.validated.params.id, active), 'Student account updated.');
  }),
  studentsCsv: asyncHandler(async (req, res) => sendCsv(res, await service.studentsCsv(), 'students.csv')),
  placementsCsv: asyncHandler(async (req, res) => sendCsv(res, await service.placementsCsv(), 'placements.csv')),
};