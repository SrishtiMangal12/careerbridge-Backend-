const router = require('express').Router();
const controller = require('../controllers/opportunityController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.get('/public', validate(schemas.listQuery), controller.publicList);
router.get('/public/:id', validate(schemas.idParam), controller.publicGet);
router.get('/', requireAuth, requireRole('student'), validate(schemas.listQuery), controller.studentList);
router.get('/recommendations', requireAuth, requireRole('student'), validate(schemas.listQuery), controller.recommended);
router.get('/admin', requireAuth, requireRole('admin'), validate(schemas.listQuery), controller.adminList);
router.post('/', requireAuth, requireRole('admin'), validate(schemas.opportunity), controller.create);
router.patch('/:id/status', requireAuth, requireRole('admin'), validate(schemas.idParam), validate(schemas.opportunityStatus), controller.status);
router.patch('/:id', requireAuth, requireRole('admin'), validate(schemas.idParam), validate(schemas.opportunityUpdate), controller.update);
router.delete('/:id', requireAuth, requireRole('admin'), validate(schemas.idParam), controller.remove);
router.get('/:id', requireAuth, requireRole('student'), validate(schemas.idParam), controller.studentGet);

module.exports = router;