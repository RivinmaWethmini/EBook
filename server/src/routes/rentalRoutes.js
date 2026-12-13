const express = require('express');
const { createRentalController } = require('../controllers/rentalController');
const { requireAuth } = require('../middleware/authMiddleware');
const { verifyCsrf } = require('../middleware/csrfMiddleware');
const validateObjectId = require('../middleware/validateObjectId');

function createRentalRoutes(rentalServiceOverride) {
  const router = express.Router();
  const controller = rentalServiceOverride
    ? createRentalController(rentalServiceOverride)
    : createRentalController();

  router.use(requireAuth);

  router.post('/checkout', verifyCsrf, controller.checkout);
  router.get('/', controller.listRentals);
  router.get('/:id', validateObjectId('id'), controller.getRentalById);

  return router;
}

module.exports = createRentalRoutes();
module.exports.createRentalRoutes = createRentalRoutes;
