const router = require('express').Router();
const controller = require('../controllers/profileController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');
const { imageUpload, resumeUpload, validateUploadedFile } = require('../middleware/upload');

router.use(requireAuth, requireRole('student'));
router.get('/', controller.get);
router.patch('/', validate(schemas.profile), controller.update);
router.post('/photo', imageUpload.single('photo'), validateUploadedFile('image'), controller.photo);
router.post('/resume', resumeUpload.single('resume'), validateUploadedFile('resume'), controller.resume);
router.get('/resume/download', controller.downloadResume);
router.delete('/resume', controller.deleteResume);
router.post('/resume/extract-skills', controller.extractSkills);
router.post('/skills/accept', validate(schemas.skills), controller.acceptSkills);
router.delete('/skills/suggestions', controller.dismissSuggestions);

module.exports = router;