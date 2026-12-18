const router = require('express').Router();
const controller = require('../controllers/applicationController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth);
router.post('/', requireRole('student'), validate(schemas.application), controller.apply);
router.get('/mine', requireRole('student'), controller.mine);
router.get('/mine/:id', requireRole('student'), validate(schemas.idParam), controller.mineGet);
router.get('/admin/export.csv', requireRole('admin'), validate(schemas.listQuery), controller.exportCsv);
router.get('/admin', requireRole('admin'), validate(schemas.listQuery), controller.adminList);
router.post('/admin/bulk-shortlist', requireRole('admin'), validate(schemas.bulkShortlist), controller.bulkShortlist);
router.patch('/admin/:id/status', requireRole('admin'), validate(schemas.idParam), validate(schemas.applicationStatus), controller.updateStatus);

module.exports = router;