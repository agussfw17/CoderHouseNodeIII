const { createApp } = require('./app');
const { InMemoryAdoptionRepository } = require('./repositories/in-memory-adoption.repository');

const port = Number(process.env.PORT) || 8080;
const adoptionRepository = new InMemoryAdoptionRepository();
const app = createApp({ adoptionRepository });

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`API de adopciones escuchando en el puerto ${port}`);
});

function shutdown(signal) {
  console.log(`${signal} recibido. Cerrando servidor...`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
