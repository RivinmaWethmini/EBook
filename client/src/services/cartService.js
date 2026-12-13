import api from './api';

export async function fetchCart() {
  const response = await api.get('/cart');
  return response.data.data.cart;
}

export async function addCartItem({ bookId, format, quantity }) {
  const response = await api.post('/cart/items', { bookId, format, quantity });
  return response.data.data.cart;
}

export async function updateCartItem(itemId, { quantity, format }) {
  const payload = { quantity };
  if (format) payload.format = format;
  const response = await api.patch(`/cart/items/${itemId}`, payload);
  return response.data.data.cart;
}

export async function removeCartItem(itemId) {
  const response = await api.delete(`/cart/items/${itemId}`);
  return response.data.data.cart;
}

export async function mergeGuestCart(items) {
  const response = await api.post('/cart/merge', { items });
  return response.data.data;
}
