const STORAGE_KEY = 'reading_room_guest_cart_v1';

export function readGuestCart() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.bookId === 'string' &&
          typeof item.format === 'string' &&
          Number.isInteger(item.quantity) &&
          item.quantity > 0
      )
      .map((item) => ({
        id: `${item.bookId}::${item.format}`,
        bookId: item.bookId,
        format: item.format,
        quantity: item.quantity,
        title: typeof item.title === 'string' ? item.title : 'Book',
        author: typeof item.author === 'string' ? item.author : '',
        coverUrl: typeof item.coverUrl === 'string' ? item.coverUrl : null,
      }));
  } catch {
    return [];
  }
}

export function writeGuestCart(items) {
  try {
    const sanitized = items.map((item) => ({
      bookId: item.bookId,
      format: item.format,
      quantity: item.quantity,
      title: item.title,
      author: item.author,
      coverUrl: item.coverUrl || null,
    }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
  }
}

export function clearGuestCartStorage() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
