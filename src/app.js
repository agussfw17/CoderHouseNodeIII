const express = require('express');
const { createAdoptionRouter } = require('./routes/adoption.router');
const { errorHandler, notFoundHandler } = require('./middlewares/error.middleware');

function createApp({ adoptionRepository }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/adoptions', createAdoptionRouter({ adoptionRepository }));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
