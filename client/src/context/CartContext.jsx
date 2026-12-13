import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  addCartItem,
  fetchCart,
  mergeGuestCart,
  removeCartItem,
  updateCartItem,
} from '../services/cartService';
import {
  clearGuestCartStorage,
  readGuestCart,
  writeGuestCart,
} from '../utils/guestCartStorage';
import { formatMinorCurrency, getApiErrorMessage } from '../utils/formatters';

const CartContext = createContext(null);

const DEFAULT_GUEST_FEE_MINOR = 15000;
const DEFAULT_CURRENCY = 'LKR';
const DEFAULT_RENTAL_DAYS = 14;

function buildGuestCartSummary(guestItems) {
  const totalQuantity = guestItems.reduce((sum, item) => sum + item.quantity, 0);
  const estimatedTotalMinor = totalQuantity * DEFAULT_GUEST_FEE_MINOR;

  return {
    items: guestItems.map((item) => ({
      ...item,
      rentalFeeMinor: DEFAULT_GUEST_FEE_MINOR,
      rentalFeeFormatted: formatMinorCurrency(DEFAULT_GUEST_FEE_MINOR, DEFAULT_CURRENCY),
      lineTotalMinor: DEFAULT_GUEST_FEE_MINOR * item.quantity,
      lineTotalFormatted: formatMinorCurrency(
        DEFAULT_GUEST_FEE_MINOR * item.quantity,
        DEFAULT_CURRENCY
      ),
      isAvailable: true,
      stockIssue: null,
    })),
    totalItems: guestItems.length,
    totalQuantity,
    rentalFeePerBookMinor: DEFAULT_GUEST_FEE_MINOR,
    totalFeeMinor: estimatedTotalMinor,
    totalFeeFormatted: formatMinorCurrency(estimatedTotalMinor, DEFAULT_CURRENCY),
    currency: DEFAULT_CURRENCY,
    rentalPeriodDays: DEFAULT_RENTAL_DAYS,
    hasStockIssues: false,
    isGuestCart: true,
  };
}

export function CartProvider({ children }) {
  const { user, authLoading } = useAuth();
  const [guestItems, setGuestItems] = useState(() => readGuestCart());
  const [serverCart, setServerCart] = useState(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState(null);
  const [mergeNotices, setMergeNotices] = useState([]);

  const syncAuthenticatedCart = useCallback(async () => {
    setCartLoading(true);
    setCartError(null);

    try {
      const pendingGuestItems = readGuestCart();

      if (pendingGuestItems.length > 0) {
        const payload = pendingGuestItems.map((item) => ({
          bookId: item.bookId,
          format: item.format,
          quantity: item.quantity,
        }));

        const { cart, adjustments } = await mergeGuestCart(payload);
        // Clear guest localStorage cart ONLY after successful server synchronization.
        clearGuestCartStorage();
        setGuestItems([]);
        setServerCart({ ...cart, isGuestCart: false });
        setMergeNotices(Array.isArray(adjustments) ? adjustments : []);
      } else {
        const cart = await fetchCart();
        setServerCart({ ...cart, isGuestCart: false });
      }
    } catch (error) {
      setCartError(getApiErrorMessage(error, 'Failed to synchronize your rental cart.'));
    } finally {
      setCartLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (user) {
      syncAuthenticatedCart();
    } else {
      setServerCart(null);
      setCartError(null);
      setGuestItems(readGuestCart());
    }
  }, [user, authLoading, syncAuthenticatedCart]);

  const addToCart = useCallback(
    async ({ book, format, quantity = 1 }) => {
      setCartError(null);

      if (user) {
        const updated = await addCartItem({
          bookId: book.id,
          format,
          quantity,
        });
        setServerCart({ ...updated, isGuestCart: false });
        return updated;
      }

      const formatEntry = book.formats?.find((entry) => entry.format === format);
      const maxStock = formatEntry ? formatEntry.availableCopies : 0;
      if (maxStock <= 0) {
        throw new Error(`"${book.title}" (${format}) is currently out of stock.`);
      }

      const currentItems = readGuestCart();
      const existingIndex = currentItems.findIndex(
        (item) => item.bookId === book.id && item.format === format
      );
      const existingQty = existingIndex >= 0 ? currentItems[existingIndex].quantity : 0;
      const nextQty = existingQty + quantity;

      if (nextQty > 20) {
        throw new Error('Maximum quantity per book format is 20.');
      }

      if (nextQty > maxStock) {
        throw new Error(
          `Only ${maxStock} ${maxStock === 1 ? 'copy' : 'copies'} of "${book.title}" (${format}) currently available.`
        );
      }

      const nextItems = [...currentItems];
      if (existingIndex >= 0) {
        nextItems[existingIndex] = {
          ...nextItems[existingIndex],
          quantity: nextQty,
        };
      } else {
        nextItems.push({
          id: `${book.id}::${format}`,
          bookId: book.id,
          format,
          quantity,
          title: book.title,
          author: book.author,
          coverUrl: book.coverUrl || null,
        });
      }

      writeGuestCart(nextItems);
      setGuestItems(nextItems);
      return null;
    },
    [user]
  );

  const updateItem = useCallback(
    async (itemId, { quantity, format }) => {
      setCartError(null);

      if (user) {
        const updated = await updateCartItem(itemId, { quantity, format });
        setServerCart({ ...updated, isGuestCart: false });
        return updated;
      }

      const clampedQty = Math.min(Math.max(1, quantity), 20);
      const currentItems = readGuestCart();
      const nextItems = currentItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              quantity: clampedQty,
              format: format || item.format,
              id: `${item.bookId}::${format || item.format}`,
            }
          : item
      );
      writeGuestCart(nextItems);
      setGuestItems(nextItems);
      return null;
    },
    [user]
  );

  const removeItem = useCallback(
    async (itemId) => {
      setCartError(null);

      if (user) {
        const updated = await removeCartItem(itemId);
        setServerCart({ ...updated, isGuestCart: false });
        return updated;
      }

      const currentItems = readGuestCart();
      const nextItems = currentItems.filter((item) => item.id !== itemId);
      writeGuestCart(nextItems);
      setGuestItems(nextItems);
      return null;
    },
    [user]
  );

  const refreshCart = useCallback(async () => {
    if (user) {
      const cart = await fetchCart();
      setServerCart({ ...cart, isGuestCart: false });
    } else {
      setGuestItems(readGuestCart());
    }
  }, [user]);

  const dismissMergeNotices = useCallback(() => {
    setMergeNotices([]);
  }, []);

  const cart = useMemo(() => {
    if (user) {
      return serverCart || buildGuestCartSummary([]);
    }
    return buildGuestCartSummary(guestItems);
  }, [user, serverCart, guestItems]);

  const value = useMemo(
    () => ({
      cart,
      cartLoading,
      cartError,
      mergeNotices,
      addToCart,
      updateItem,
      removeItem,
      refreshCart,
      dismissMergeNotices,
    }),
    [
      cart,
      cartLoading,
      cartError,
      mergeNotices,
      addToCart,
      updateItem,
      removeItem,
      refreshCart,
      dismissMergeNotices,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider.');
  }
  return context;
}
