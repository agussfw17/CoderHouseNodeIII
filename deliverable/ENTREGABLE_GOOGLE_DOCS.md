# Entregable final — API de adopciones

**Alumno:** COMPLETAR NOMBRE Y APELLIDO  
**Curso:** Backend III — Coderhouse  
**Fecha de verificación:** 27 de julio de 2026  
**Repositorio público:** https://github.com/agussfw17/CoderHouseNodeIII  
**Imagen pública:** https://hub.docker.com/r/agussfw17/adoptions-api

## 1. Estructura del proyecto

El proyecto implementa una API REST en capas. El router solo declara rutas y
middlewares; el controlador maneja HTTP; el servicio aplica reglas de negocio;
y el repositorio abstrae la persistencia. Esta separación permite reemplazar la
persistencia real por fakes durante los tests.

```text
.
|-- src/
|   |-- controllers/
|   |   `-- adoption.controller.js
|   |-- middlewares/
|   |   |-- adoption-validation.middleware.js
|   |   `-- error.middleware.js
|   |-- repositories/
|   |   `-- in-memory-adoption.repository.js
|   |-- routes/
|   |   `-- adoption.router.js
|   |-- services/
|   |   `-- adoption.service.js
|   |-- utils/
|   |   `-- app-error.js
|   |-- app.js
|   `-- server.js
|-- test/
|   |-- adoption.router.test.js
|   `-- in-memory-adoption.repository.test.js
|-- .dockerignore
|-- .gitignore
|-- Dockerfile
|-- package-lock.json
|-- package.json
|-- README.md
`-- vitest.config.js
```

## 2. Código de la aplicación

### `src/app.js`

```javascript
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
```

### `src/server.js`

```javascript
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
```

### `src/routes/adoption.router.js`

```javascript
const { Router } = require('express');
const { AdoptionService } = require('../services/adoption.service');
const { createAdoptionController } = require('../controllers/adoption.controller');
const {
  validateCreateAdoption,
  validateUpdateAdoption,
  validateId
} = require('../middlewares/adoption-validation.middleware');

function createAdoptionRouter({ adoptionRepository }) {
  const router = Router();
  const service = new AdoptionService(adoptionRepository);
  const controller = createAdoptionController(service);

  router.get('/', controller.list);
  router.get('/:id', validateId, controller.getById);
  router.post('/', validateCreateAdoption, controller.create);
  router.put('/:id', validateId, validateUpdateAdoption, controller.update);
  router.delete('/:id', validateId, controller.remove);

  return router;
}

module.exports = { createAdoptionRouter };
```

### `src/controllers/adoption.controller.js`

```javascript
function createAdoptionController(service) {
  return {
    list: async (_req, res, next) => {
      try {
        const adoptions = await service.list();
        res.status(200).json({ status: 'success', payload: adoptions });
      } catch (error) {
        next(error);
      }
    },

    getById: async (req, res, next) => {
      try {
        const adoption = await service.getById(req.params.id);
        res.status(200).json({ status: 'success', payload: adoption });
      } catch (error) {
        next(error);
      }
    },

    create: async (req, res, next) => {
      try {
        const adoption = await service.create(req.body);
        res.status(201).json({ status: 'success', payload: adoption });
      } catch (error) {
        next(error);
      }
    },

    update: async (req, res, next) => {
      try {
        const adoption = await service.update(req.params.id, req.body);
        res.status(200).json({ status: 'success', payload: adoption });
      } catch (error) {
        next(error);
      }
    },

    remove: async (req, res, next) => {
      try {
        await service.remove(req.params.id);
        res.status(204).send();
      } catch (error) {
        next(error);
      }
    }
  };
}

module.exports = { createAdoptionController };
```

### `src/services/adoption.service.js`

```javascript
const { randomUUID } = require('node:crypto');
const { AppError } = require('../utils/app-error');

class AdoptionService {
  constructor(repository) {
    this.repository = repository;
  }

  async list() {
    return this.repository.findAll();
  }

  async getById(id) {
    const adoption = await this.repository.findById(id);
    if (!adoption) {
      throw new AppError('Adopción no encontrada', 404);
    }
    return adoption;
  }

  async create(data) {
    const adoption = {
      id: randomUUID(),
      petName: data.petName.trim(),
      adopterName: data.adopterName.trim(),
      status: data.status || 'pending',
      createdAt: new Date().toISOString()
    };
    return this.repository.create(adoption);
  }

  async update(id, data) {
    const current = await this.repository.findById(id);
    if (!current) {
      throw new AppError('Adopción no encontrada', 404);
    }

    const changes = {};
    if (data.petName !== undefined) changes.petName = data.petName.trim();
    if (data.adopterName !== undefined) changes.adopterName = data.adopterName.trim();
    if (data.status !== undefined) changes.status = data.status;

    return this.repository.update(id, changes);
  }

  async remove(id) {
    const removed = await this.repository.delete(id);
    if (!removed) {
      throw new AppError('Adopción no encontrada', 404);
    }
  }
}

module.exports = { AdoptionService };
```

### `src/repositories/in-memory-adoption.repository.js`

```javascript
class InMemoryAdoptionRepository {
  constructor(seed = []) {
    this.items = new Map(seed.map((item) => [item.id, { ...item }]));
  }

  async findAll() {
    return [...this.items.values()].map((item) => ({ ...item }));
  }

  async findById(id) {
    const item = this.items.get(id);
    return item ? { ...item } : null;
  }

  async create(adoption) {
    this.items.set(adoption.id, { ...adoption });
    return { ...adoption };
  }

  async update(id, changes) {
    const updated = { ...this.items.get(id), ...changes };
    this.items.set(id, updated);
    return { ...updated };
  }

  async delete(id) {
    return this.items.delete(id);
  }
}

module.exports = { InMemoryAdoptionRepository };
```

### `src/middlewares/adoption-validation.middleware.js`

```javascript
const allowedStatuses = new Set(['pending', 'approved', 'rejected']);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sendValidationError(res, errors) {
  return res.status(400).json({
    status: 'error',
    error: 'Datos inválidos',
    details: errors
  });
}

function validateId(req, res, next) {
  if (!uuidPattern.test(req.params.id)) {
    return sendValidationError(res, ['id debe ser un UUID válido']);
  }
  next();
}

function validateCreateAdoption(req, res, next) {
  const errors = [];
  if (typeof req.body.petName !== 'string' || !req.body.petName.trim()) {
    errors.push('petName es obligatorio');
  }
  if (typeof req.body.adopterName !== 'string' || !req.body.adopterName.trim()) {
    errors.push('adopterName es obligatorio');
  }
  if (req.body.status !== undefined && !allowedStatuses.has(req.body.status)) {
    errors.push('status debe ser pending, approved o rejected');
  }
  if (errors.length) return sendValidationError(res, errors);
  next();
}

function validateUpdateAdoption(req, res, next) {
  const allowedFields = ['petName', 'adopterName', 'status'];
  const fields = Object.keys(req.body);
  const errors = [];

  if (!fields.some((field) => allowedFields.includes(field))) {
    errors.push('Debe enviar al menos un campo editable');
  }
  if (req.body.petName !== undefined &&
      (typeof req.body.petName !== 'string' || !req.body.petName.trim())) {
    errors.push('petName no puede estar vacío');
  }
  if (req.body.adopterName !== undefined &&
      (typeof req.body.adopterName !== 'string' || !req.body.adopterName.trim())) {
    errors.push('adopterName no puede estar vacío');
  }
  if (req.body.status !== undefined && !allowedStatuses.has(req.body.status)) {
    errors.push('status debe ser pending, approved o rejected');
  }
  if (errors.length) return sendValidationError(res, errors);
  next();
}

module.exports = { validateCreateAdoption, validateUpdateAdoption, validateId };
```

### `src/middlewares/error.middleware.js`

```javascript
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
```

### `src/utils/app-error.js`

```javascript
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = { AppError };
```

## 3. Tests funcionales

Los tests usan Supertest para ejecutar requests contra Express y un repositorio
fake construido con mocks de Vitest. Se validan caminos de éxito, datos
inválidos, recursos inexistentes y errores inesperados de persistencia para
todos los endpoints declarados en `adoption.router.js`.

### `test/adoption.router.test.js`

```javascript
const request = require('supertest');
const { createApp } = require('../src/app');

const VALID_ID = '7f47a6b8-98e8-4f52-8a88-c7624d6cb248';
const SECOND_ID = 'aa739914-88cd-4b88-9dea-df48b069225f';

function adoption(overrides = {}) {
  return {
    id: VALID_ID,
    petName: 'Milo',
    adopterName: 'Ana Pérez',
    status: 'pending',
    createdAt: '2026-07-27T12:00:00.000Z',
    ...overrides
  };
}

function createFakeRepository() {
  return {
    findAll: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn()
  };
}

describe('adoption.router - tests funcionales', () => {
  let repository;
  let app;

  beforeEach(() => {
    repository = createFakeRepository();
    app = createApp({ adoptionRepository: repository });
  });

  describe('GET /api/adoptions', () => {
    it('devuelve todas las adopciones', async () => {
      repository.findAll.mockResolvedValue([adoption()]);

      const response = await request(app).get('/api/adoptions');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        status: 'success',
        payload: [adoption()]
      });
      expect(repository.findAll).toHaveBeenCalledOnce();
    });

    it('responde 500 si falla el repositorio', async () => {
      repository.findAll.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app).get('/api/adoptions');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        status: 'error',
        error: 'Error interno del servidor'
      });
    });
  });

  describe('GET /api/adoptions/:id', () => {
    it('devuelve una adopción existente', async () => {
      repository.findById.mockResolvedValue(adoption());

      const response = await request(app).get(`/api/adoptions/${VALID_ID}`);

      expect(response.status).toBe(200);
      expect(response.body.payload.id).toBe(VALID_ID);
      expect(repository.findById).toHaveBeenCalledWith(VALID_ID);
    });

    it('responde 404 si la adopción no existe', async () => {
      repository.findById.mockResolvedValue(null);

      const response = await request(app).get(`/api/adoptions/${VALID_ID}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Adopción no encontrada');
    });

    it('responde 400 ante un id inválido y no consulta el repositorio', async () => {
      const response = await request(app).get('/api/adoptions/id-invalido');

      expect(response.status).toBe(400);
      expect(response.body.details).toContain('id debe ser un UUID válido');
      expect(repository.findById).not.toHaveBeenCalled();
    });

    it('responde 500 si falla el repositorio', async () => {
      repository.findById.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app).get(`/api/adoptions/${VALID_ID}`);

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Error interno del servidor');
    });
  });

  describe('POST /api/adoptions', () => {
    it('crea una adopción válida con estado pending por defecto', async () => {
      repository.create.mockImplementation(async (item) => item);

      const response = await request(app)
        .post('/api/adoptions')
        .send({ petName: '  Luna ', adopterName: ' Juan López ' });

      expect(response.status).toBe(201);
      expect(response.body.payload).toMatchObject({
        petName: 'Luna',
        adopterName: 'Juan López',
        status: 'pending'
      });
      expect(response.body.payload.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      );
      expect(response.body.payload.createdAt).toEqual(expect.any(String));
      expect(repository.create).toHaveBeenCalledOnce();
    });

    it('crea una adopción con un estado permitido', async () => {
      repository.create.mockImplementation(async (item) => item);

      const response = await request(app)
        .post('/api/adoptions')
        .send({ petName: 'Luna', adopterName: 'Juan', status: 'approved' });

      expect(response.status).toBe(201);
      expect(response.body.payload.status).toBe('approved');
    });

    it.each([
      [{ adopterName: 'Ana' }, 'petName es obligatorio'],
      [{ petName: 'Milo' }, 'adopterName es obligatorio'],
      [
        { petName: 'Milo', adopterName: 'Ana', status: 'unknown' },
        'status debe ser pending, approved o rejected'
      ]
    ])('responde 400 ante un body inválido', async (body, expectedError) => {
      const response = await request(app).post('/api/adoptions').send(body);

      expect(response.status).toBe(400);
      expect(response.body.details).toContain(expectedError);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('responde 500 si falla la creación', async () => {
      repository.create.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app)
        .post('/api/adoptions')
        .send({ petName: 'Milo', adopterName: 'Ana' });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Error interno del servidor');
    });
  });

  describe('PUT /api/adoptions/:id', () => {
    it('actualiza los campos enviados sin borrar el resto', async () => {
      repository.findById.mockResolvedValue(adoption());
      repository.update.mockImplementation(async (id, changes) =>
        adoption({ id, ...changes })
      );

      const response = await request(app)
        .put(`/api/adoptions/${VALID_ID}`)
        .send({ petName: '  Nala  ', adopterName: '  Sol  ', status: 'approved' });

      expect(response.status).toBe(200);
      expect(response.body.payload).toMatchObject({
        petName: 'Nala',
        adopterName: 'Sol',
        status: 'approved'
      });
      expect(repository.update).toHaveBeenCalledWith(VALID_ID, {
        petName: 'Nala',
        adopterName: 'Sol',
        status: 'approved'
      });
    });

    it.each([
      [{ petName: 'Nala' }, { petName: 'Nala' }],
      [{ adopterName: 'Sol' }, { adopterName: 'Sol' }],
      [{ status: 'rejected' }, { status: 'rejected' }]
    ])('permite una actualización parcial', async (body, expectedChanges) => {
      repository.findById.mockResolvedValue(adoption());
      repository.update.mockImplementation(async (id, changes) =>
        adoption({ id, ...changes })
      );

      const response = await request(app)
        .put(`/api/adoptions/${VALID_ID}`)
        .send(body);

      expect(response.status).toBe(200);
      expect(repository.update).toHaveBeenCalledWith(VALID_ID, expectedChanges);
    });

    it('responde 404 si la adopción no existe', async () => {
      repository.findById.mockResolvedValue(null);

      const response = await request(app)
        .put(`/api/adoptions/${VALID_ID}`)
        .send({ status: 'rejected' });

      expect(response.status).toBe(404);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it.each([
      [{}, 'Debe enviar al menos un campo editable'],
      [{ petName: ' ' }, 'petName no puede estar vacío'],
      [{ adopterName: '' }, 'adopterName no puede estar vacío'],
      [{ status: 'invalid' }, 'status debe ser pending, approved o rejected']
    ])('responde 400 ante una actualización inválida', async (body, expectedError) => {
      const response = await request(app)
        .put(`/api/adoptions/${VALID_ID}`)
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body.details).toContain(expectedError);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('responde 400 ante un id inválido', async () => {
      const response = await request(app)
        .put('/api/adoptions/id-invalido')
        .send({ status: 'approved' });

      expect(response.status).toBe(400);
      expect(repository.findById).not.toHaveBeenCalled();
    });

    it('responde 500 si falla el repositorio', async () => {
      repository.findById.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app)
        .put(`/api/adoptions/${VALID_ID}`)
        .send({ status: 'approved' });

      expect(response.status).toBe(500);
    });
  });

  describe('DELETE /api/adoptions/:id', () => {
    it('elimina una adopción existente', async () => {
      repository.delete.mockResolvedValue(true);

      const response = await request(app).delete(`/api/adoptions/${SECOND_ID}`);

      expect(response.status).toBe(204);
      expect(response.body).toEqual({});
      expect(repository.delete).toHaveBeenCalledWith(SECOND_ID);
    });

    it('responde 404 si la adopción no existe', async () => {
      repository.delete.mockResolvedValue(false);

      const response = await request(app).delete(`/api/adoptions/${VALID_ID}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Adopción no encontrada');
    });

    it('responde 400 ante un id inválido', async () => {
      const response = await request(app).delete('/api/adoptions/id-invalido');

      expect(response.status).toBe(400);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('responde 500 si falla el repositorio', async () => {
      repository.delete.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app).delete(`/api/adoptions/${VALID_ID}`);

      expect(response.status).toBe(500);
    });
  });

  describe('rutas auxiliares', () => {
    it('expone un health check', async () => {
      const response = await request(app).get('/health');
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });

    it('responde 404 para rutas inexistentes', async () => {
      const response = await request(app).get('/api/unknown');
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('Ruta no encontrada');
    });
  });
});
```

### `test/in-memory-adoption.repository.test.js`

```javascript
const {
  InMemoryAdoptionRepository
} = require('../src/repositories/in-memory-adoption.repository');

describe('InMemoryAdoptionRepository', () => {
  it('permite crear, listar, buscar, actualizar y eliminar sin compartir referencias', async () => {
    const original = { id: '1', petName: 'Milo', status: 'pending' };
    const repository = new InMemoryAdoptionRepository([original]);

    original.petName = 'Cambio externo';
    expect((await repository.findAll())[0].petName).toBe('Milo');

    const found = await repository.findById('1');
    found.petName = 'Otro cambio externo';
    expect((await repository.findById('1')).petName).toBe('Milo');

    const created = await repository.create({ id: '2', petName: 'Luna' });
    created.petName = 'Cambio';
    expect((await repository.findById('2')).petName).toBe('Luna');

    const updated = await repository.update('2', { status: 'approved' });
    expect(updated).toEqual({ id: '2', petName: 'Luna', status: 'approved' });

    expect(await repository.delete('2')).toBe(true);
    expect(await repository.findById('2')).toBeNull();
  });
});
```

### Configuración de cobertura

```javascript
const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.js'],
      exclude: ['src/server.js'],
      thresholds: {
        statements: 95,
        branches: 90,
        functions: 95,
        lines: 95
      }
    }
  }
});
```

### Evidencia real de ejecución

```text
> coderhouse-node-iii-adoptions@1.0.0 test:coverage
> vitest run --coverage


 RUN  v4.1.10 C:/Users/Karata/Desktop/CoderHouse/CoderHouseNodeIII
      Coverage enabled with v8


 Test Files  2 passed (2)
      Tests  30 passed (30)
   Start at  20:52:45
   Duration  6.73s (transform 118ms, setup 0ms, import 5.09s, tests 514ms, environment 0ms)

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 100% ( 127/127 )
Branches     : 100% ( 55/55 )
Functions    : 100% ( 31/31 )
Lines        : 100% ( 119/119 )
================================================================================
```

## 4. Dockerización

Se usa una construcción multi-stage basada en Node 22 Alpine. La primera etapa
instala de manera reproducible únicamente las dependencias de producción. La
segunda copia solo los archivos necesarios, ejecuta con el usuario no
privilegiado `node` y expone un health check.

### Dockerfile completo

```dockerfile
# syntax=docker/dockerfile:1

FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
```

### .dockerignore completo

```text
node_modules
coverage
test
.git
.gitignore
.env
.env.*
npm-debug.log*
*.md
deliverable
```

### Nombre y tag

```text
agussfw17/adoptions-api:1.0.0
```

### Construcción

```bash
docker build -t agussfw17/adoptions-api:1.0.0 .
```

### Evidencia real de construcción

```text
��d o c k e r . e x e   :   # 0   b u i l d i n g   w i t h   " d e s k t o p - l i n u x "   i n s t a n c e   u s i n g   d o c k e r   d r i v e r  
 E n   l � n e a :   2   C a r � c t e r :   1  
 +   &   ' C : \ P r o g r a m   F i l e s \ D o c k e r \ D o c k e r \ r e s o u r c e s \ b i n \ d o c k e r . e x e '   b u i l d   - - p   . . .  
 +   ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~  
         +   C a t e g o r y I n f o                     :   N o t S p e c i f i e d :   ( # 0   b u i l d i n g   w i t . . . g   d o c k e r   d r i v e r : S t r i n g )   [ ] ,   R e m o t e E x c e p t i o n  
         +   F u l l y Q u a l i f i e d E r r o r I d   :   N a t i v e C o m m a n d E r r o r  
    
  
 # 1   [ i n t e r n a l ]   l o a d   b u i l d   d e f i n i t i o n   f r o m   D o c k e r f i l e  
 # 1   t r a n s f e r r i n g   d o c k e r f i l e :  
 # 1   t r a n s f e r r i n g   d o c k e r f i l e :   6 8 2 B   0 . 0 s   d o n e  
 # 1   D O N E   0 . 2 s  
  
 # 2   r e s o l v e   i m a g e   c o n f i g   f o r   d o c k e r - i m a g e : / / d o c k e r . i o / d o c k e r / d o c k e r f i l e : 1  
 # 2   . . .  
  
 # 3   [ a u t h ]   d o c k e r / d o c k e r f i l e : p u l l   t o k e n   f o r   r e g i s t r y - 1 . d o c k e r . i o  
 # 3   D O N E   0 . 0 s  
  
 # 2   r e s o l v e   i m a g e   c o n f i g   f o r   d o c k e r - i m a g e : / / d o c k e r . i o / d o c k e r / d o c k e r f i l e : 1  
 # 2   D O N E   3 . 1 s  
  
 # 4   d o c k e r - i m a g e : / / d o c k e r . i o / d o c k e r / d o c k e r f i l e : 1 @ s h a 2 5 6 : 8 7 9 9 9 a a 3 d 4 2 b d c 6 b e a 6 0 5 6 5 0 8 3 e e 1 7 e 8 6 d 1 f 3 3 3 9 8 0 2 f 5 4 3 c 0 d 0 3 9 9 8 5 8 0 f 9 c b 8 9  
 # 4   r e s o l v e   d o c k e r . i o / d o c k e r / d o c k e r f i l e : 1 @ s h a 2 5 6 : 8 7 9 9 9 a a 3 d 4 2 b d c 6 b e a 6 0 5 6 5 0 8 3 e e 1 7 e 8 6 d 1 f 3 3 3 9 8 0 2 f 5 4 3 c 0 d 0 3 9 9 8 5 8 0 f 9 c b 8 9   0 . 1 s    
 d o n e  
 # 4   D O N E   0 . 1 s  
  
 # 4   d o c k e r - i m a g e : / / d o c k e r . i o / d o c k e r / d o c k e r f i l e : 1 @ s h a 2 5 6 : 8 7 9 9 9 a a 3 d 4 2 b d c 6 b e a 6 0 5 6 5 0 8 3 e e 1 7 e 8 6 d 1 f 3 3 3 9 8 0 2 f 5 4 3 c 0 d 0 3 9 9 8 5 8 0 f 9 c b 8 9  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   0 B   /   1 4 . 3 6 M B   0 . 2 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 . 0 5 M B   /   1 4 . 3 6 M B   0 . 5 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   2 . 1 0 M B   /   1 4 . 3 6 M B   0 . 6 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   3 . 1 5 M B   /   1 4 . 3 6 M B   0 . 9 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   4 . 1 9 M B   /   1 4 . 3 6 M B   1 . 1 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   5 . 2 4 M B   /   1 4 . 3 6 M B   1 . 2 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   6 . 2 9 M B   /   1 4 . 3 6 M B   1 . 4 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   7 . 3 4 M B   /   1 4 . 3 6 M B   1 . 7 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   8 . 3 9 M B   /   1 4 . 3 6 M B   1 . 8 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   9 . 4 4 M B   /   1 4 . 3 6 M B   2 . 0 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 0 . 4 9 M B   /   1 4 . 3 6 M B   2 . 1 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 1 . 5 3 M B   /   1 4 . 3 6 M B   2 . 4 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 2 . 5 8 M B   /   1 4 . 3 6 M B   2 . 6 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 3 . 6 3 M B   /   1 4 . 3 6 M B   2 . 7 s  
 # 4   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   1 4 . 3 6 M B   /   1 4 . 3 6 M B   2 . 8 s   d o n e  
 # 4   e x t r a c t i n g   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7  
 # 4   e x t r a c t i n g   s h a 2 5 6 : 5 0 b a 5 2 c d 6 a 2 c 0 1 e a f 1 a 9 e f b e d c 7 c 7 5 b 5 d a 5 e 3 9 6 5 c 1 5 8 6 0 0 1 c 7 2 2 9 8 0 4 8 7 a 7 3 f d 7   0 . 2 s   d o n e  
 # 4   D O N E   3 . 2 s  
  
 # 5   [ i n t e r n a l ]   l o a d   m e t a d a t a   f o r   d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e  
 # 5   . . .  
  
 # 6   [ a u t h ]   l i b r a r y / n o d e : p u l l   t o k e n   f o r   r e g i s t r y - 1 . d o c k e r . i o  
 # 6   D O N E   0 . 0 s  
  
 # 5   [ i n t e r n a l ]   l o a d   m e t a d a t a   f o r   d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e  
 # 5   D O N E   1 . 5 s  
  
 # 7   [ i n t e r n a l ]   l o a d   . d o c k e r i g n o r e  
 # 7   t r a n s f e r r i n g   c o n t e x t :   1 2 7 B   0 . 0 s   d o n e  
 # 7   D O N E   0 . 1 s  
  
 # 8   [ d e p e n d e n c i e s   1 / 4 ]   F R O M    
 d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e @ s h a 2 5 6 : 1 6 e 2 2 a 5 5 0 f 3 8 6 3 2 0 6 a 3 f 7 0 1 4 4 8 c 4 5 f 7 9 1 2 c 6 8 9 6 a 6 2 d e 4 3 a d d 4 3 b b 9 c 8 6 1 3 0 c 3 e 2  
 # 8   r e s o l v e   d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e @ s h a 2 5 6 : 1 6 e 2 2 a 5 5 0 f 3 8 6 3 2 0 6 a 3 f 7 0 1 4 4 8 c 4 5 f 7 9 1 2 c 6 8 9 6 a 6 2 d e 4 3 a d d 4 3 b b 9 c 8 6 1 3 0 c 3 e 2    
 0 . 0 s   d o n e  
 # 8   D O N E   0 . 3 s  
  
 # 9   [ i n t e r n a l ]   l o a d   b u i l d   c o n t e x t  
 # 9   t r a n s f e r r i n g   c o n t e x t :   9 8 . 8 2 k B   0 . 1 s   d o n e  
 # 9   D O N E   0 . 2 s  
  
 # 8   [ d e p e n d e n c i e s   1 / 4 ]   F R O M    
 d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e @ s h a 2 5 6 : 1 6 e 2 2 a 5 5 0 f 3 8 6 3 2 0 6 a 3 f 7 0 1 4 4 8 c 4 5 f 7 9 1 2 c 6 8 9 6 a 6 2 d e 4 3 a d d 4 3 b b 9 c 8 6 1 3 0 c 3 e 2  
 # 8   s h a 2 5 6 : d 1 0 f f 5 8 6 f 6 b d b d d 6 0 0 0 a 7 0 a 9 1 4 e 5 6 b f 0 5 b e d c 7 8 d e 3 3 1 1 d 0 8 a 9 5 3 6 4 3 9 8 2 d 8 4 e 2 3   0 B   /   4 4 6 B   0 . 2 s  
 # 8   s h a 2 5 6 : d 1 0 f f 5 8 6 f 6 b d b d d 6 0 0 0 a 7 0 a 9 1 4 e 5 6 b f 0 5 b e d c 7 8 d e 3 3 1 1 d 0 8 a 9 5 3 6 4 3 9 8 2 d 8 4 e 2 3   4 4 6 B   /   4 4 6 B   0 . 2 s   d o n e  
 # 8   s h a 2 5 6 : 1 d 4 d 1 0 1 c e a a d 3 9 f b 5 6 d c a c 0 b b 6 c c 2 9 1 e 6 c d e c 3 b 7 1 1 7 8 6 f 0 c 8 2 b 0 5 0 b 5 b 5 b 8 5 6 9 0   0 B   /   1 . 2 6 M B   0 . 3 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   0 B   /   5 2 . 3 1 M B   0 . 2 s  
 # 8   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4   0 B   /   3 . 8 5 M B   0 . 2 s  
 # 8   s h a 2 5 6 : 1 d 4 d 1 0 1 c e a a d 3 9 f b 5 6 d c a c 0 b b 6 c c 2 9 1 e 6 c d e c 3 b 7 1 1 7 8 6 f 0 c 8 2 b 0 5 0 b 5 b 5 b 8 5 6 9 0   1 . 2 6 M B   /   1 . 2 6 M B   0 . 6 s   d o n e  
 # 8   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4   1 . 0 5 M B   /   3 . 8 5 M B   0 . 8 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   3 . 1 5 M B   /   5 2 . 3 1 M B   1 . 2 s  
 # 8   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4   2 . 1 0 M B   /   3 . 8 5 M B   1 . 0 s  
 # 8   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4   3 . 8 5 M B   /   3 . 8 5 M B   1 . 2 s   d o n e  
 # 8   e x t r a c t i n g   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4  
 # 8   e x t r a c t i n g   s h a 2 5 6 : 5 5 a f a 1 e c c 2 1 d 2 b b 5 e 5 0 4 5 f 3 2 d a f e e 5 6 2 7 2 f f d 8 9 8 6 0 b a c 2 6 f 6 c 3 2 1 2 3 4 3 9 a f 2 6 a 4   0 . 3 s   d o n e  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   6 . 2 9 M B   /   5 2 . 3 1 M B   1 . 8 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   9 . 4 4 M B   /   5 2 . 3 1 M B   2 . 2 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   1 2 . 5 8 M B   /   5 2 . 3 1 M B   3 . 0 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   1 5 . 7 3 M B   /   5 2 . 3 1 M B   3 . 4 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   1 8 . 8 7 M B   /   5 2 . 3 1 M B   4 . 0 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   2 2 . 0 2 M B   /   5 2 . 3 1 M B   4 . 6 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   2 5 . 1 7 M B   /   5 2 . 3 1 M B   5 . 2 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   2 8 . 3 1 M B   /   5 2 . 3 1 M B   8 . 1 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   3 1 . 4 6 M B   /   5 2 . 3 1 M B   8 . 5 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   3 4 . 6 0 M B   /   5 2 . 3 1 M B   9 . 1 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   3 7 . 7 5 M B   /   5 2 . 3 1 M B   9 . 7 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   4 0 . 8 9 M B   /   5 2 . 3 1 M B   1 0 . 3 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   4 4 . 0 4 M B   /   5 2 . 3 1 M B   1 1 . 1 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   4 7 . 1 9 M B   /   5 2 . 3 1 M B   1 1 . 7 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   5 0 . 3 3 M B   /   5 2 . 3 1 M B   1 2 . 3 s  
 # 8   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   5 2 . 3 1 M B   /   5 2 . 3 1 M B   1 4 . 6 s   d o n e  
 # 8   e x t r a c t i n g   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1  
 # 8   e x t r a c t i n g   s h a 2 5 6 : 3 f 4 c 1 6 4 6 3 4 d 2 5 1 a 8 b 2 5 6 1 5 1 a 9 e 1 c 1 d 3 e 5 c 5 b 2 1 f 1 9 7 4 f 0 0 a 2 1 3 8 7 5 e 6 6 e 3 f a 0 8 0 1   1 . 6 s   d o n e  
 # 8   D O N E   1 6 . 5 s  
  
 # 8   [ d e p e n d e n c i e s   1 / 4 ]   F R O M    
 d o c k e r . i o / l i b r a r y / n o d e : 2 2 - a l p i n e @ s h a 2 5 6 : 1 6 e 2 2 a 5 5 0 f 3 8 6 3 2 0 6 a 3 f 7 0 1 4 4 8 c 4 5 f 7 9 1 2 c 6 8 9 6 a 6 2 d e 4 3 a d d 4 3 b b 9 c 8 6 1 3 0 c 3 e 2  
 # 8   e x t r a c t i n g   s h a 2 5 6 : 1 d 4 d 1 0 1 c e a a d 3 9 f b 5 6 d c a c 0 b b 6 c c 2 9 1 e 6 c d e c 3 b 7 1 1 7 8 6 f 0 c 8 2 b 0 5 0 b 5 b 5 b 8 5 6 9 0   0 . 1 s   d o n e  
 # 8   e x t r a c t i n g   s h a 2 5 6 : d 1 0 f f 5 8 6 f 6 b d b d d 6 0 0 0 a 7 0 a 9 1 4 e 5 6 b f 0 5 b e d c 7 8 d e 3 3 1 1 d 0 8 a 9 5 3 6 4 3 9 8 2 d 8 4 e 2 3   0 . 1 s   d o n e  
 # 8   D O N E   1 6 . 7 s  
  
 # 1 0   [ d e p e n d e n c i e s   2 / 4 ]   W O R K D I R   / a p p  
 # 1 0   D O N E   0 . 5 s  
  
 # 1 1   [ d e p e n d e n c i e s   3 / 4 ]   C O P Y   p a c k a g e . j s o n   p a c k a g e - l o c k . j s o n   . /  
 # 1 1   D O N E   0 . 1 s  
  
 # 1 2   [ d e p e n d e n c i e s   4 / 4 ]   R U N   n p m   c i   - - o m i t = d e v   & &   n p m   c a c h e   c l e a n   - - f o r c e  
 # 1 2   2 . 3 0 4    
 # 1 2   2 . 3 0 4   a d d e d   6 7   p a c k a g e s ,   a n d   a u d i t e d   6 8   p a c k a g e s   i n   2 s  
 # 1 2   2 . 3 0 4    
 # 1 2   2 . 3 0 4   2 6   p a c k a g e s   a r e   l o o k i n g   f o r   f u n d i n g  
 # 1 2   2 . 3 0 4       r u n   ` n p m   f u n d `   f o r   d e t a i l s  
 # 1 2   2 . 3 1 0    
 # 1 2   2 . 3 1 0   f o u n d   0   v u l n e r a b i l i t i e s  
 # 1 2   2 . 3 1 5   n p m   n o t i c e  
 # 1 2   2 . 3 1 5   n p m   n o t i c e   N e w   m a j o r   v e r s i o n   o f   n p m   a v a i l a b l e !   1 0 . 9 . 8   - >   1 2 . 0 . 1  
 # 1 2   2 . 3 1 5   n p m   n o t i c e   C h a n g e l o g :   h t t p s : / / g i t h u b . c o m / n p m / c l i / r e l e a s e s / t a g / v 1 2 . 0 . 1  
 # 1 2   2 . 3 1 5   n p m   n o t i c e   T o   u p d a t e   r u n :   n p m   i n s t a l l   - g   n p m @ 1 2 . 0 . 1  
 # 1 2   2 . 3 1 5   n p m   n o t i c e  
 # 1 2   2 . 5 3 2   n p m   w a r n   u s i n g   - - f o r c e   R e c o m m e n d e d   p r o t e c t i o n s   d i s a b l e d .  
 # 1 2   D O N E   2 . 9 s  
  
 # 1 3   [ r u n t i m e   3 / 5 ]   C O P Y   - - f r o m = d e p e n d e n c i e s   - - c h o w n = n o d e : n o d e   / a p p / n o d e _ m o d u l e s   . / n o d e _ m o d u l e s  
 # 1 3   D O N E   0 . 3 s  
  
 # 1 4   [ r u n t i m e   4 / 5 ]   C O P Y   - - c h o w n = n o d e : n o d e   p a c k a g e . j s o n   . /  
 # 1 4   D O N E   0 . 1 s  
  
 # 1 5   [ r u n t i m e   5 / 5 ]   C O P Y   - - c h o w n = n o d e : n o d e   s r c   . / s r c  
 # 1 5   D O N E   0 . 1 s  
  
 # 1 6   e x p o r t i n g   t o   i m a g e  
 # 1 6   e x p o r t i n g   l a y e r s  
 # 1 6   e x p o r t i n g   l a y e r s   0 . 4 s   d o n e  
 # 1 6   e x p o r t i n g   m a n i f e s t   s h a 2 5 6 : d f 5 a 7 0 e 3 b 2 1 2 c e f f 1 2 7 e 6 f 7 0 b 5 1 8 5 c 2 1 e 0 1 b 4 8 6 6 9 f 0 3 6 6 b d c 4 b 9 c 2 5 c 2 8 0 e 3 a f d   0 . 0 s   d o n e  
 # 1 6   e x p o r t i n g   c o n f i g   s h a 2 5 6 : 8 6 9 8 a 4 5 4 b 6 c f 2 5 2 7 a 0 4 f 4 b 3 8 7 c 2 4 4 7 0 e 8 f 5 e 7 5 2 3 d d 7 0 a 1 e 5 7 b c 0 f b 5 2 5 3 e 8 9 d b 2   0 . 0 s   d o n e  
 # 1 6   e x p o r t i n g   a t t e s t a t i o n   m a n i f e s t   s h a 2 5 6 : f 2 8 0 8 8 3 6 d 8 c 9 5 d 5 7 c b 1 e 7 1 5 e a 8 1 f f 8 f 2 b c f 6 1 f c b 0 9 4 4 7 9 c 8 b b 6 7 d a 7 c 3 3 e b 0 0 a 5  
 # 1 6   e x p o r t i n g   a t t e s t a t i o n   m a n i f e s t   s h a 2 5 6 : f 2 8 0 8 8 3 6 d 8 c 9 5 d 5 7 c b 1 e 7 1 5 e a 8 1 f f 8 f 2 b c f 6 1 f c b 0 9 4 4 7 9 c 8 b b 6 7 d a 7 c 3 3 e b 0 0 a 5   0 . 0 s   d o n e  
 # 1 6   e x p o r t i n g   m a n i f e s t   l i s t   s h a 2 5 6 : 4 8 a f b f a 2 4 9 a 0 3 7 8 1 b f b 4 5 d 0 f b 5 6 3 0 5 e c 9 2 1 e d 6 1 e 7 f 7 7 5 f b 0 2 3 5 1 e a 6 3 d 4 0 f 9 e 6 c   0 . 0 s   d o n e  
 # 1 6   n a m i n g   t o   d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i : 1 . 0 . 0   0 . 0 s   d o n e  
 # 1 6   u n p a c k i n g   t o   d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i : 1 . 0 . 0  
 # 1 6   u n p a c k i n g   t o   d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i : 1 . 0 . 0   0 . 3 s   d o n e  
 # 1 6   n a m i n g   t o   d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i : l a t e s t   d o n e  
 # 1 6   u n p a c k i n g   t o   d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i : l a t e s t   0 . 0 s   d o n e  
 # 1 6   D O N E   1 . 0 s  
 
```

### Ejecución

```bash
docker run --name adoptions-api -p 8080:8080 agussfw17/adoptions-api:1.0.0
curl http://localhost:8080/health
```

Respuesta esperada: `{"status":"ok"}`.

### Evidencia real de ejecución

```text
��C o n t a i n e r I d = e 6 4 7 6 6 7 1 5 b c f 3 4 9 4 b e b c b 7 8 d 6 f 0 e c d f 8 6 f 0 b 2 8 a e 4 1 a 5 2 7 1 0 e 8 e a 8 b 0 b b 5 9 f 2 a a 8  
 H T T P H e a l t h = o k  
 C r e a t e d I d = b 8 4 c a 2 d 5 - 6 5 f 7 - 4 4 a 2 - 8 f 7 3 - 0 7 0 5 f a 3 3 b e e 4  
 D o c k e r H e a l t h = h e a l t h y  
  
 A P I   d e   a d o p c i o n e s   e s c u c h a n d o   e n   e l   p u e r t o   8 0 8 0  
 
```

## 5. Evidencia de ejecución local

```text
Health        : ok
CreatedId     : a9609c77-38ae-45af-baf1-94405341c422
AdoptionCount : 1

API de adopciones escuchando en el puerto 3001
```

El puerto 3001 se utilizó porque el 8080 estaba ocupado localmente por Oracle
XML DB. Dentro de Docker la aplicación usa normalmente el puerto 8080.

## 6. Escaneo básico de seguridad

```text
found 0 vulnerabilities
```

Cuando la imagen esté construida:

```bash
docker scout quickview agussfw17/adoptions-api:1.0.0
docker scout cves agussfw17/adoptions-api:1.0.0
```

## 7. Publicación

```bash
docker login
docker push agussfw17/adoptions-api:1.0.0
docker tag agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest
docker push agussfw17/adoptions-api:latest
```

### Evidencia real de publicación en DockerHub

```text
��T h e   p u s h   r e f e r s   t o   r e p o s i t o r y   [ d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i ]  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   P u s h e d  
 e 0 c 9 d 4 e d b a 6 8 :   P u s h e d  
 1 4 7 f 4 8 2 5 0 c b b :   P u s h e d  
 b b 3 3 d d 1 a a f 8 7 :   P u s h e d  
 a a 1 0 d a 6 f 4 f f 2 :   P u s h e d  
 c 2 2 c 7 0 8 0 5 3 0 f :   P u s h e d  
 1 d 4 d 1 0 1 c e a a d :   P u s h e d  
 5 5 a f a 1 e c c 2 1 d :   P u s h e d  
 3 f 4 c 1 6 4 6 3 4 d 2 :   P u s h e d  
 1 . 0 . 0 :   d i g e s t :   s h a 2 5 6 : 4 8 a f b f a 2 4 9 a 0 3 7 8 1 b f b 4 5 d 0 f b 5 6 3 0 5 e c 9 2 1 e d 6 1 e 7 f 7 7 5 f b 0 2 3 5 1 e a 6 3 d 4 0 f 9 e 6 c   s i z e :   8 5 6  
 

��T h e   p u s h   r e f e r s   t o   r e p o s i t o r y   [ d o c k e r . i o / a g u s s f w 1 7 / a d o p t i o n s - a p i ]  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 e 0 c 9 d 4 e d b a 6 8 :   L a y e r   a l r e a d y   e x i s t s  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   W a i t i n g  
 a a 1 0 d a 6 f 4 f f 2 :   W a i t i n g  
 d 1 0 f f 5 8 6 f 6 b d :   W a i t i n g  
 c 2 2 c 7 0 8 0 5 3 0 f :   W a i t i n g  
 b b 3 3 d d 1 a a f 8 7 :   W a i t i n g  
 3 f 4 c 1 6 4 6 3 4 d 2 :   W a i t i n g  
 1 d 4 d 1 0 1 c e a a d :   W a i t i n g  
 5 5 a f a 1 e c c 2 1 d :   W a i t i n g  
 1 4 7 f 4 8 2 5 0 c b b :   L a y e r   a l r e a d y   e x i s t s  
 d 1 0 f f 5 8 6 f 6 b d :   L a y e r   a l r e a d y   e x i s t s  
 c 2 2 c 7 0 8 0 5 3 0 f :   L a y e r   a l r e a d y   e x i s t s  
 b b 3 3 d d 1 a a f 8 7 :   L a y e r   a l r e a d y   e x i s t s  
 3 f 4 c 1 6 4 6 3 4 d 2 :   L a y e r   a l r e a d y   e x i s t s  
 1 d 4 d 1 0 1 c e a a d :   L a y e r   a l r e a d y   e x i s t s  
 5 5 a f a 1 e c c 2 1 d :   L a y e r   a l r e a d y   e x i s t s  
 a a 1 0 d a 6 f 4 f f 2 :   A l r e a d y   e x i s t s  
 l a t e s t :   d i g e s t :   s h a 2 5 6 : 4 8 a f b f a 2 4 9 a 0 3 7 8 1 b f b 4 5 d 0 f b 5 6 3 0 5 e c 9 2 1 e d 6 1 e 7 f 7 7 5 f b 0 2 3 5 1 e a 6 3 d 4 0 f 9 e 6 c   s i z e :   8 5 6  
 
```

## 8. README completo

# API de adopciones — Entregable Backend III

API REST desarrollada con Node.js y Express. Incluye tests funcionales de todos
los endpoints del router de adopciones, dependencias externas aisladas mediante
un repositorio fake, cobertura automática y una imagen Docker optimizada.

## Enlaces públicos

- Repositorio GitHub: https://github.com/agussfw17/CoderHouseNodeIII
- Imagen DockerHub: https://hub.docker.com/r/agussfw17/adoptions-api

## Tecnologías

- Node.js 22
- Express 5
- Vitest 4 y V8 Coverage
- Supertest
- Docker con Node Alpine

## Estructura del proyecto

```text
.
|-- src/
|   |-- controllers/
|   |   `-- adoption.controller.js
|   |-- middlewares/
|   |   |-- adoption-validation.middleware.js
|   |   `-- error.middleware.js
|   |-- repositories/
|   |   `-- in-memory-adoption.repository.js
|   |-- routes/
|   |   `-- adoption.router.js
|   |-- services/
|   |   `-- adoption.service.js
|   |-- utils/
|   |   `-- app-error.js
|   |-- app.js
|   `-- server.js
|-- test/
|   |-- adoption.router.test.js
|   `-- in-memory-adoption.repository.test.js
|-- .dockerignore
|-- .gitignore
|-- Dockerfile
|-- package-lock.json
|-- package.json
|-- README.md
`-- vitest.config.js
```

- `routes`: declara los endpoints HTTP.
- `controllers`: transforma requests y responses.
- `services`: contiene las reglas de negocio.
- `repositories`: abstrae la persistencia; la implementación incluida usa memoria.
- `middlewares`: valida datos y centraliza errores.
- `test`: contiene tests funcionales HTTP y tests del fake en memoria.
- `vitest.config.js`: configura cobertura y umbrales mínimos.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Comprueba el estado del servicio |
| `GET` | `/api/adoptions` | Lista las adopciones |
| `GET` | `/api/adoptions/:id` | Obtiene una adopción |
| `POST` | `/api/adoptions` | Crea una adopción |
| `PUT` | `/api/adoptions/:id` | Actualiza total o parcialmente una adopción |
| `DELETE` | `/api/adoptions/:id` | Elimina una adopción |

Los identificadores son UUID. Los estados permitidos son `pending`, `approved`
y `rejected`.

Ejemplo de creación:

```bash
curl -X POST http://localhost:8080/api/adoptions \
  -H "Content-Type: application/json" \
  -d '{"petName":"Milo","adopterName":"Ana","status":"pending"}'
```

## Ejecución local

Requisitos: Node.js 20 o superior.

```bash
npm ci
npm start
```

La API queda disponible en `http://localhost:8080`. Para elegir otro puerto:

```powershell
$env:PORT=3001
npm start
```

## Tests

Instalar las dependencias y ejecutar:

```bash
npm ci
npm test
```

Para generar el informe de cobertura:

```bash
npm run test:coverage
```

El reporte HTML queda en `coverage/index.html`.

Los tests funcionales usan Supertest para hacer requests HTTP a la aplicación
sin abrir un puerto. Cada prueba recibe un repositorio fake cuyas funciones son
mocks de Vitest. De esta forma no depende de MongoDB, una API externa ni datos
compartidos.

La batería cubre:

- Listado correcto y error del repositorio.
- Consulta individual, UUID inválido, inexistencia y error interno.
- Creación válida, estado predeterminado, estados permitidos, campos faltantes
  y error de persistencia.
- Actualización completa y parcial, datos inválidos, inexistencia y error.
- Eliminación correcta, UUID inválido, inexistencia y error.
- Health check y rutas inexistentes.
- Operaciones y aislamiento de referencias del repositorio en memoria.

Resultado verificado:

```text
Test Files  2 passed (2)
Tests       30 passed (30)

Statements : 100%
Branches   : 100%
Functions  : 100%
Lines      : 100%
```

## Docker

### Construir la imagen

```bash
docker build -t agussfw17/adoptions-api:1.0.0 .
```

### Ejecutar el contenedor

```bash
docker run --name adoptions-api -p 8080:8080 \
  agussfw17/adoptions-api:1.0.0
```

Comprobar el servicio:

```bash
curl http://localhost:8080/health
```

Respuesta esperada:

```json
{"status":"ok"}
```

Detener y eliminar el contenedor:

```bash
docker stop adoptions-api
docker rm adoptions-api
```

### Publicar en DockerHub

```bash
docker login
docker push agussfw17/adoptions-api:1.0.0
docker tag agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest
docker push agussfw17/adoptions-api:latest
```

La página pública tendrá el formato:

```text
https://hub.docker.com/r/agussfw17/adoptions-api
```

### Escaneo de seguridad

Dependencias de producción:

```bash
npm audit --omit=dev
```

Resultado verificado:

```text
found 0 vulnerabilities
```

Escaneo de la imagen, una vez construida:

```bash
docker scout quickview agussfw17/adoptions-api:1.0.0
docker scout cves agussfw17/adoptions-api:1.0.0
```

## Decisiones de optimización de Docker

- `node:22-alpine` reduce el tamaño de la imagen base.
- La etapa `dependencies` separa la instalación y aprovecha la caché de capas.
- `npm ci --omit=dev` instala exactamente el lockfile y excluye Vitest,
  Supertest y herramientas que no son necesarias en producción.
- La etapa final copia únicamente las dependencias de producción y `src`.
- El proceso se ejecuta con el usuario sin privilegios `node`.
- `.dockerignore` evita enviar dependencias, cobertura, Git y documentación al
  contexto de construcción.
- `HEALTHCHECK` verifica que la API responda correctamente.
- La aplicación maneja `SIGTERM` para cerrar de forma ordenada.

## Evidencia local

Ejecución directa con `PORT=3001 npm start`:

```text
Health        : ok
CreatedId     : a9609c77-38ae-45af-baf1-94405341c422
AdoptionCount : 1

API de adopciones escuchando en el puerto 3001
```

Construcción y ejecución verificadas con Docker Desktop 4.83.0:

```text
Image=[agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest]
Size=58081085 bytes
HTTPHealth=ok
DockerHealth=healthy
API de adopciones escuchando en el puerto 8080
```

Los logs completos se encuentran en `deliverable/docker-build.log` y
`deliverable/docker-run.log`.

## Persistencia

Este entregable usa almacenamiento en memoria para que sea autocontenido y para
demostrar claramente el uso de fakes. Los datos se reinician cada vez que se
reinicia el proceso o contenedor.
