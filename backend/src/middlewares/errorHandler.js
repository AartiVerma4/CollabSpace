export const errorHandler = (err, req, res, next) => {
  // In DEMO mode, Mongoose operations buffer and timeout.
  // Instead of a 500 error after 10s, return safe empty data instantly.
  if (
    process.env.DEMO_MODE === 'true' &&
    err?.name === 'MongooseError' &&
    err?.message?.includes('buffering timed out')
  ) {
    if (req.method === 'GET') {
      // Arrays for list endpoints, empty object for single-resource endpoints
      const hasMongoId = req.path.match(/\/[a-f0-9]{24}(\/|$)/i);
      return res.status(200).json(hasMongoId ? {} : []);
    }
    return res.status(200).json({
      status: 'demo',
      message: 'Running in Demo Mode. Connect MongoDB Atlas for full persistence.'
    });
  }

  console.error('Unhandled Error:', err.message || err);

  const statusCode = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    status: 'error',
    statusCode,
    message,
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {})
  });
};
