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
