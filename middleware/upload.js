const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { AppError } = require('../utils/errors');

function uploadRoot() {
  return process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(__dirname, '..', 'uploads');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function storage(folder) {
  return multer.diskStorage({
    destination(req, file, cb) {
      const dest = path.join(uploadRoot(), folder);
      ensureDir(dest);
      cb(null, dest);
    },
    filename(req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  });
}

function resumeFilter(req, file, cb) {
  const allowed = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowed.includes(file.mimetype) || !['.pdf', '.docx'].includes(ext)) {
    return cb(new AppError('Upload a PDF or DOCX resume.', 400));
  }
  return cb(null, true);
}

function imageFilter(req, file, cb) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowed.includes(file.mimetype) || !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    return cb(new AppError('Upload a JPG, PNG, or WEBP image.', 400));
  }
  return cb(null, true);
}

const resumeUpload = multer({
  storage: storage('resumes'),
  fileFilter: resumeFilter,
  limits: { fileSize: (Number(process.env.MAX_RESUME_MB) || 5) * 1024 * 1024 },
});

const imageUpload = multer({
  storage: storage('images'),
  fileFilter: imageFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
});

function uploadErrorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The file is larger than the allowed size.' : err.message;
    return res.status(400).json({ success: false, message });
  }
  return next(err);
}

function validateUploadedFile(kind) {
  return (req, res, next) => {
    if (!req.file) return next();
    let descriptor;
    let valid = false;
    try {
      const header = Buffer.alloc(12);
      descriptor = fs.openSync(req.file.path, 'r');
      const bytesRead = fs.readSync(descriptor, header, 0, header.length, 0);
      const bytes = header.subarray(0, bytesRead);
      const extension = path.extname(req.file.originalname || '').toLowerCase();
      if (kind === 'resume') {
        valid = extension === '.pdf'
          ? bytes.subarray(0, 5).toString() === '%PDF-'
          : extension === '.docx' && bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
      } else if (extension === '.png') {
        valid = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      } else if (extension === '.jpg' || extension === '.jpeg') {
        valid = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
      } else if (extension === '.webp') {
        valid = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
      }
    } catch (error) {
      return next(error);
    } finally {
      if (descriptor != null) fs.closeSync(descriptor);
    }
    if (valid) return next();
    fs.unlink(req.file.path, () => {});
    return next(new AppError(kind === 'resume'
      ? 'The resume content does not match a valid PDF or DOCX file.'
      : 'The image content does not match its file type.', 400));
  };
}

function resolveStoredFile(folder, storedName) {
  if (!storedName || storedName.includes('..') || storedName.includes('/') || storedName.includes('\\')) {
    return null;
  }
  const root = path.resolve(uploadRoot(), folder);
  const full = path.resolve(root, storedName);
  if (!full.startsWith(root)) return null;
  if (!fs.existsSync(full)) return null;
  return full;
}

function removeStoredFile(folder, storedName) {
  const full = resolveStoredFile(folder, storedName);
  if (full) fs.unlink(full, () => {});
}

function safeDownloadName(name, fallback) {
  const cleaned = String(name || fallback || 'download').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  return cleaned || 'download';
}

module.exports = {
  uploadRoot,
  resumeUpload,
  imageUpload,
  validateUploadedFile,
  uploadErrorHandler,
  resolveStoredFile,
  removeStoredFile,
  safeDownloadName,
};
