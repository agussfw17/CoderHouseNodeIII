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
