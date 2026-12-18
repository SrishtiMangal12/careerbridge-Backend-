const router = require('express').Router();
const controller = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.use(requireAuth);
router.get('/', validate(schemas.genericQuery), controller.list);
router.patch('/read-all', controller.readAll);
router.patch('/:id/read', validate(schemas.idParam), controller.read);

module.exports = router;