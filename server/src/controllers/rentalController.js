const rentalService = require('../services/RentalService');
const asyncHandler = require('../utils/asyncHandler');
const {
  validateCheckoutInput,
  validateRentalListQuery,
} = require('../validators/rentalValidator');

function createRentalController(service = rentalService) {
  const checkout = asyncHandler(async (req, res) => {
    const { idempotencyKey } = validateCheckoutInput(req);
    const result = await service.checkout(req.user, { idempotencyKey });

    const statusCode = result.idempotentReplay ? 200 : 201;
    res.status(statusCode).json({
      success: true,
      message: result.idempotentReplay
        ? 'Existing rental order returned for this checkout request.'
        : 'Rental order confirmed successfully.',
      data: result,
    });
  });

  const listRentals = asyncHandler(async (req, res) => {
    const pagination = validateRentalListQuery(req.query);
    const data = await service.listUserRentals(req.user._id, pagination);

    res.status(200).json({
      success: true,
      data,
    });
  });

  const getRentalById = asyncHandler(async (req, res) => {
    const order = await service.getUserRentalById(req.user._id, req.params.id);

    res.status(200).json({
      success: true,
      data: { order },
    });
  });

  return {
    checkout,
    listRentals,
    getRentalById,
  };
}

module.exports = createRentalController();
module.exports.createRentalController = createRentalController;
