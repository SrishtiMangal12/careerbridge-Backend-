const router = require('express').Router();
const controller = require('../controllers/chatController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');

router.post('/reply', requireAuth, validate(schemas.chat), controller.reply);

module.exports = router;