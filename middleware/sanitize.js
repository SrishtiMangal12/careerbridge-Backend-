function sanitize(req, res, next) {
  strip(req.body);
  strip(req.params);
  if (req.query && typeof req.query === 'object') strip(req.query);
  next();
}

function strip(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach(strip);
    return;
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete value[key];
    } else {
      strip(value[key]);
    }
  }
}

module.exports = { sanitize };
