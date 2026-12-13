function formatMinorCurrency(amountMinor, currency = 'LKR') {
  const safeAmount = Number.isInteger(amountMinor) ? amountMinor : 0;
  const major = (safeAmount / 100).toFixed(2);
  return `${currency} ${major}`;
}

module.exports = {
  formatMinorCurrency,
};
