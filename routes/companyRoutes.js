const router = require('express').Router();
const controller = require('../controllers/opportunityController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { schemas } = require('../middleware/schemas');
const { imageUpload, validateUploadedFile } = require('../middleware/upload');

router.use(requireAuth, requireRole('admin'));
router.get('/', validate(schemas.genericQuery), controller.companies);
router.get('/:id', validate(schemas.idParam), controller.company);
router.post('/', imageUpload.single('logo'), validateUploadedFile('image'), validate(schemas.company), controller.createCompany);
router.patch('/:id', validate(schemas.idParam), imageUpload.single('logo'), validateUploadedFile('image'), validate(schemas.companyUpdate), controller.updateCompany);
router.delete('/:id', validate(schemas.idParam), controller.removeCompany);

module.exports = router;