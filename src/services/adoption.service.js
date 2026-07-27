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
