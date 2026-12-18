const router = require('express').Router();
const controller = require('../controllers/mockInterviewController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth, requireRole('student'));
router.get('/', controller.list);
router.patch('/:id/progress', validate(schemas.idParam), validate(schemas.interviewProgress), controller.setCompleted);

module.exports = router;
