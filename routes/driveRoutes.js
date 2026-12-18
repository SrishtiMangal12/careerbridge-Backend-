const router = require('express').Router();
const controller = require('../controllers/opportunityController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth, requireRole('admin'));
router.get('/', validate(schemas.genericQuery), controller.drives);
router.post('/', validate(schemas.drive), controller.createDrive);
router.patch('/:id', validate(schemas.idParam), validate(schemas.driveUpdate), controller.updateDrive);
router.delete('/:id', validate(schemas.idParam), controller.removeDrive);

module.exports = router;