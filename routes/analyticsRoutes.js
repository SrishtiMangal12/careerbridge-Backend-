const router = require('express').Router();
const controller = require('../controllers/analyticsController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth);
router.get('/dashboard', validate(schemas.genericQuery), controller.dashboard);
router.use(requireRole('admin'));
router.get('/overview', controller.overview);
router.get('/students/export.csv', controller.studentsCsv);
router.get('/placements/export.csv', controller.placementsCsv);
router.get('/students', validate(schemas.listQuery), controller.students);
router.get('/students/:id', validate(schemas.idParam), controller.student);
router.patch('/students/:id/active', validate(schemas.idParam), validate(schemas.studentActive), controller.setStudentActive);

module.exports = router;