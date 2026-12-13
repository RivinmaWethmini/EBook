import api from './api';

export async function fetchBooks(params = {}, signal) {
  const cleanParams = {};
  if (params.search) cleanParams.search = params.search;
  if (params.category) cleanParams.category = params.category;
  if (params.format) cleanParams.format = params.format;
  if (params.availability) cleanParams.availability = params.availability;
  if (params.page) cleanParams.page = params.page;
  if (params.limit) cleanParams.limit = params.limit;

  const response = await api.get('/books', { params: cleanParams, signal });
  return response.data.data;
}

export async function fetchBookById(bookId, signal) {
  const response = await api.get(`/books/${bookId}`, { signal });
  return response.data.data.book;
}
