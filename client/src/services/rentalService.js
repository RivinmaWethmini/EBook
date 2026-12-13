import api from './api';

export async function submitCheckout(idempotencyKey) {
  const response = await api.post(
    '/rentals/checkout',
    {},
    {
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    }
  );
  return response.data.data;
}

export async function fetchRentals({ page = 1, limit = 10 } = {}, signal) {
  const response = await api.get('/rentals', {
    params: { page, limit },
    signal,
  });
  return response.data.data;
}

export async function fetchRentalById(orderId, signal) {
  const response = await api.get(`/rentals/${orderId}`, { signal });
  return response.data.data.order;
}
