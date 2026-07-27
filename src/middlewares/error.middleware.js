function notFoundHandler(req, res) {
  res.status(404).json({
    status: 'error',
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`
  });
}

function errorHandler(error, _req, res, _next) {
  const statusCode = error.statusCode || 500;
  const message = statusCode === 500 ? 'Error interno del servidor' : error.message;

  res.status(statusCode).json({ status: 'error', error: message });
}

module.exports = { errorHandler, notFoundHandler };
