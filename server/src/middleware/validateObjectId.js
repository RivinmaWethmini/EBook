const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

function validateObjectId(paramName = 'id') {
  return function objectIdValidator(req, _res, next) {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(
        new AppError(400, `Invalid identifier provided for ${paramName}.`, {
          code: 'INVALID_ID',
        })
      );
    }
    return next();
  };
}

module.exports = validateObjectId;
