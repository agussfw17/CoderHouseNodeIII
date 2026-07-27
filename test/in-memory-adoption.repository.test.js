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
