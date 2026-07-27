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
