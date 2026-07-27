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
