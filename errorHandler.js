const { ZodError } = require('zod');

function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      error: 'Duplicate record violates unique constraint',
      target: err.meta?.target,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Record not found' });
  }

  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error('[CREDO ERROR]', err);
  }
  return res.status(status).json({
    error: err.message || 'Internal server error',
  });
}

module.exports = { errorHandler };
