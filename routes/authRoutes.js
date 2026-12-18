const router = require('express').Router();
const controller = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');
const { authRateLimit } = require('../middleware/rateLimit');

router.post('/register', authRateLimit, validate(schemas.auth.register), controller.register);
router.post('/login', authRateLimit, validate(schemas.auth.login), controller.login);
router.post('/forgot-password', authRateLimit, validate(schemas.auth.email), controller.forgotPassword);
router.post('/reset-password', authRateLimit, validate(schemas.auth.resetPassword), controller.resetPassword);
router.get('/me', requireAuth, controller.me);
router.post('/change-password', requireAuth, validate(schemas.auth.changePassword), controller.changePassword);
router.patch('/preferences', requireAuth, validate(schemas.auth.preferences), controller.preferences);

module.exports = router;