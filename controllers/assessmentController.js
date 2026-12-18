const service = require('../services/assessmentService');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');
const { roundDefaults } = require('../utils/assessmentDefaults');

module.exports = {
  list: asyncHandler(async (req, res) => send(res, await service.listForStudent(req.user), 'Assessments loaded.')),
  get: asyncHandler(async (req, res) => send(res, await service.getForStudent(req.user, req.validated.params.id), 'Assessment loaded.')),
  start: asyncHandler(async (req, res) => send(
    res,
    await service.startAttempt(req.user, req.validated.params.assessmentId, req.validated.params.roundKey),
    'Assessment attempt started.',
    201
  )),
  attempt: asyncHandler(async (req, res) => send(res, await service.getAttempt(req.user, req.validated.params.id), 'Attempt loaded.')),
  saveAnswers: asyncHandler(async (req, res) => send(
    res,
    await service.saveAnswers(req.user, req.validated.params.id, req.validated.body.answers),
    'Answers saved.'
  )),
  submit: asyncHandler(async (req, res) => send(
    res,
    await service.submitAttempt(req.user, req.validated.params.id, req.validated.body.answers),
    'Attempt submitted.'
  )),
  result: asyncHandler(async (req, res) => send(res, await service.resultForStudent(req.user, req.validated.params.id), 'Assessment result loaded.')),
  results: asyncHandler(async (req, res) => send(res, await service.listResults(req.user), 'Assessment results loaded.')),
  adminList: asyncHandler(async (req, res) => send(res, await service.adminResults(req.validated.query), 'Assessment results loaded.')),
  create: asyncHandler(async (req, res) => send(res, await service.createAssessment(req.validated.body, req.user), 'Assessment created.', 201)),
  adminListAssessments: asyncHandler(async (req, res) => send(res, await service.listAssessmentsAdmin(), 'Assessments loaded.')),
  roundDefaults: asyncHandler(async (req, res) => send(res, roundDefaults, 'Assessment round defaults loaded.')),
  update: asyncHandler(async (req, res) => send(res, await service.updateAssessment(req.validated.params.id, req.validated.body), 'Assessment updated.')),
  remove: asyncHandler(async (req, res) => {
    await service.deleteAssessment(req.validated.params.id);
    return send(res, null, 'Assessment deleted.');
  }),
  questions: asyncHandler(async (req, res) => send(res, await service.listQuestions(req.validated.query), 'Question bank loaded.')),
  facets: asyncHandler(async (req, res) => send(res, await service.questionFacets(), 'Question bank filters loaded.')),
  createQuestion: asyncHandler(async (req, res) => send(res, await service.createQuestion(req.validated.body), 'Question created.', 201)),
  updateQuestion: asyncHandler(async (req, res) => send(res, await service.updateQuestion(req.validated.params.id, req.validated.body), 'Question updated.')),
  removeQuestion: asyncHandler(async (req, res) => {
    await service.deleteQuestion(req.validated.params.id);
    return send(res, null, 'Question deleted.');
  }),
};