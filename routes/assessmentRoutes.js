const router = require('express').Router();
const controller = require('../controllers/assessmentController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth);
router.get('/', requireRole('student'), controller.list);
router.get('/results', requireRole('student'), controller.results);
router.get('/results/:id', requireRole('student'), validate(schemas.idParam), controller.result);
router.post('/:assessmentId/rounds/:roundKey/start', requireRole('student'), validate(schemas.assessmentParam), controller.start);
router.get('/attempts/:id', requireRole('student'), validate(schemas.idParam), controller.attempt);
router.put('/attempts/:id/answers', requireRole('student'), validate(schemas.idParam), validate(schemas.answer), controller.saveAnswers);
router.post('/attempts/:id/submit', requireRole('student'), validate(schemas.idParam), validate(schemas.answer), controller.submit);
router.get('/admin/results', requireRole('admin'), validate(schemas.listQuery), controller.adminList);
router.get('/admin', requireRole('admin'), controller.adminListAssessments);
router.get('/admin/round-defaults', requireRole('admin'), controller.roundDefaults);
router.get('/admin/questions/facets', requireRole('admin'), controller.facets);
router.get('/admin/questions', requireRole('admin'), validate(schemas.listQuery), controller.questions);
router.post('/admin/questions', requireRole('admin'), validate(schemas.question), controller.createQuestion);
router.patch('/admin/questions/:id', requireRole('admin'), validate(schemas.idParam), validate(schemas.questionUpdate), controller.updateQuestion);
router.delete('/admin/questions/:id', requireRole('admin'), validate(schemas.idParam), controller.removeQuestion);
router.post('/admin', requireRole('admin'), validate(schemas.assessment), controller.create);
router.patch('/admin/:id', requireRole('admin'), validate(schemas.idParam), validate(schemas.assessmentUpdate), controller.update);
router.delete('/admin/:id', requireRole('admin'), validate(schemas.idParam), controller.remove);
router.get('/:id', requireRole('student'), validate(schemas.idParam), controller.get);

module.exports = router;