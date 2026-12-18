const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found.' });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Please check the highlighted fields.',
      errors: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const enrollment = fields.includes('enrollmentNumber');
    return res.status(409).json({
      success: false,
      message: enrollment
        ? 'That enrollment number is already in use.'
        : fields.includes('student')
          ? 'You have already applied to this opportunity.'
          : 'A record with that value already exists.',
    });
  }
  const status = err.statusCode || 500;
  if (status >= 500) console.error('[error]', err);
  const body = {
    success: false,
    message: status >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message || 'Something went wrong.',
  };
  if (err instanceof AppError && err.extra && Object.keys(err.extra).length) {
    Object.assign(body, err.extra);
  }
  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
