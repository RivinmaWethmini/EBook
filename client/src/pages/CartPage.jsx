import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { submitCheckout } from '../services/rentalService';
import { generateIdempotencyKey, getApiErrorMessage } from '../utils/formatters';
import AlertBanner from '../components/AlertBanner';

export default function CartPage() {
  const { isAuthenticated } = useAuth();
  const {
    cart,
    cartLoading,
    cartError,
    mergeNotices,
    updateItem,
    removeItem,
    refreshCart,
    dismissMergeNotices,
  } = useCart();

  const navigate = useNavigate();
  const [actionError, setActionError] = useState(null);
  const [busyItemId, setBusyItemId] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);

  // Keep a stable idempotency key for the current cart composition so accidental
  // double submissions or retries return the same order instead of creating duplicates.
  const idempotencyKeyRef = useRef(generateIdempotencyKey());
  const cartFingerprint = cart.items
    .map((item) => `${item.bookId}:${item.format}:${item.quantity}`)
    .join('|');

  useEffect(() => {
    idempotencyKeyRef.current = generateIdempotencyKey();
  }, [cartFingerprint]);

  async function handleQuantityChange(item, nextQuantity) {
    if (!Number.isInteger(nextQuantity) || nextQuantity < 1) return;
    setActionError(null);
    setBusyItemId(item.id);

    try {
      await updateItem(item.id, { quantity: nextQuantity, format: item.format });
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Unable to update item quantity.'));
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleFormatChange(item, nextFormat) {
    setActionError(null);
    setBusyItemId(item.id);

    try {
      await updateItem(item.id, { quantity: item.quantity, format: nextFormat });
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Unable to change book format.'));
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleRemove(itemId) {
    setActionError(null);
    setBusyItemId(itemId);

    try {
      await removeItem(itemId);
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Unable to remove item.'));
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleCheckout() {
    if (!isAuthenticated) {
      navigate('/login?next=%2Fcart');
      return;
    }

    setActionError(null);
    setCheckingOut(true);

    try {
      const result = await submitCheckout(idempotencyKeyRef.current);
      await refreshCart();
      navigate(`/orders/${result.order.id}`, {
        state: {
          order: result.order,
          emailDelivery: result.emailDelivery,
        },
      });
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Checkout failed. Please review your cart.'));
      await refreshCart();
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <section aria-labelledby="cart-heading">
      <div className="page-header">
        <div>
          <h1 id="cart-heading">Rental Cart</h1>
          <p className="page-header__subtitle">
            {isAuthenticated
              ? 'Your cart is saved to your library account and revalidated at checkout.'
              : 'Guest cart saved in this browser. Sign in to merge and complete your rental.'}
          </p>
        </div>
        <Link to="/books" className="btn btn--outline">
          Continue Browsing
        </Link>
      </div>

      {mergeNotices.length > 0 && (
        <AlertBanner
          variant="warning"
          title="Cart updated during sign-in merge:"
          onDismiss={dismissMergeNotices}
        >
          <ul className="alert__list">
            {mergeNotices.map((notice, index) => (
              <li key={`${notice.bookId || 'item'}-${index}`}>{notice.message}</li>
            ))}
          </ul>
        </AlertBanner>
      )}

      {(cartError || actionError) && (
        <AlertBanner variant="error">{actionError || cartError}</AlertBanner>
      )}

      {cartLoading ? (
        <div className="loading-state" role="status">
          Loading your rental cart...
        </div>
      ) : cart.items.length === 0 ? (
        <div className="empty-state">
          <h2>Your rental cart is empty</h2>
          <p>Explore the catalog and select a format to add books for a 14-day rental.</p>
          <Link to="/books" className="btn btn--primary">
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-list">
            {cart.items.map((item) => {
              const isBusy = busyItemId === item.id;
              const maxAllowed = item.availableCopies
                ? Math.min(item.availableCopies, 20)
                : 20;

              return (
                <article key={item.id} className="cart-item">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt={`Cover of ${item.title}`}
                      className="cart-item__cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="cart-item__cover" />
                  )}

                  <div>
                    <h2 className="cart-item__title">
                      <Link to={`/books/${item.bookId}`}>{item.title}</Link>
                    </h2>
                    <p className="cart-item__author">{item.author}</p>

                    {item.stockIssue && (
                      <p className="field__error" role="alert">
                        {item.stockIssue}
                      </p>
                    )}

                    <div className="cart-item__controls">
                      {Array.isArray(item.supportedFormats) && item.supportedFormats.length > 1 ? (
                        <label>
                          <span style={{ marginRight: '0.35rem', fontSize: '0.85rem' }}>
                            Format:
                          </span>
                          <select
                            aria-label={`Format for ${item.title}`}
                            value={item.format}
                            disabled={isBusy || checkingOut}
                            onChange={(event) => handleFormatChange(item, event.target.value)}
                          >
                            {item.supportedFormats.map((fmt) => (
                              <option
                                key={fmt.format}
                                value={fmt.format}
                                disabled={fmt.availableCopies <= 0 && fmt.format !== item.format}
                              >
                                {fmt.format} ({fmt.availableCopies} avail.)
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <span className="format-tag">{item.format}</span>
                      )}

                      <label>
                        <span style={{ marginRight: '0.35rem', fontSize: '0.85rem' }}>Qty:</span>
                        <input
                          type="number"
                          aria-label={`Quantity for ${item.title}`}
                          min={1}
                          max={Math.max(1, maxAllowed)}
                          value={item.quantity}
                          disabled={isBusy || checkingOut}
                          style={{ width: '70px' }}
                          onChange={(event) => {
                            const parsed = Number.parseInt(event.target.value, 10);
                            if (Number.isInteger(parsed)) {
                              handleQuantityChange(item, parsed);
                            }
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        className="btn btn--danger-link"
                        disabled={isBusy || checkingOut}
                        onClick={() => handleRemove(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="cart-item__price">
                    <div>{item.lineTotalFormatted}</div>
                    <div className="field__hint">{item.rentalFeeFormatted} each</div>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="panel" aria-label="Rental summary">
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.75rem' }}>Rental Summary</h2>

            <div className="summary-row">
              <span>Total copies</span>
              <strong>{cart.totalQuantity}</strong>
            </div>

            <div className="summary-row">
              <span>Rental duration</span>
              <strong>{cart.rentalPeriodDays} days</strong>
            </div>

            <div className="summary-row summary-row--total">
              <span>{isAuthenticated ? 'Total Rental Fee' : 'Estimated Fee'}</span>
              <span>{cart.totalFeeFormatted}</span>
            </div>

            <p className="field__hint" style={{ marginTop: '0.75rem' }}>
              Mock checkout only — no payment details are collected. Final totals and stock are
              verified on the server.
            </p>

            {isAuthenticated ? (
              <button
                type="button"
                className="btn btn--primary"
                style={{ width: '100%', marginTop: '0.75rem' }}
                disabled={checkingOut || cart.hasStockIssues}
                onClick={handleCheckout}
              >
                {checkingOut ? 'Completing Rental...' : 'Confirm Rental Checkout'}
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.75rem' }}>
                <Link to="/login?next=%2Fcart" className="btn btn--primary" style={{ width: '100%' }}>
                  Sign In to Checkout
                </Link>
                <Link
                  to="/register?next=%2Fcart"
                  className="btn btn--outline"
                  style={{ width: '100%' }}
                >
                  Create Account
                </Link>
              </div>
            )}

            {cart.hasStockIssues && (
              <p className="field__error" style={{ marginTop: '0.75rem' }}>
                Please resolve the stock notices above before completing checkout.
              </p>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
