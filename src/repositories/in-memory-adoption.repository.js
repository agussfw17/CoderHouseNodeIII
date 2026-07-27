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
