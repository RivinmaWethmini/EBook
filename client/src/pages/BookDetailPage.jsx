import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchBookById } from '../services/bookService';
import { useCart } from '../context/CartContext';
import { getApiErrorMessage } from '../utils/formatters';
import AlertBanner from '../components/AlertBanner';

export default function BookDetailPage() {
  const { id } = useParams();
  const { addToCart } = useCart();

  const [book, setBook] = useState(null);
  const [selectedFormat, setSelectedFormat] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    async function loadBook() {
      setLoading(true);
      setError(null);
      setFeedback(null);

      try {
        const loaded = await fetchBookById(id, controller.signal);
        if (!ignore) {
          setBook(loaded);
          const firstAvailable = loaded.formats.find((entry) => entry.availableCopies > 0);
          setSelectedFormat(firstAvailable ? firstAvailable.format : loaded.formats[0]?.format || '');
          setQuantity(1);
        }
      } catch (err) {
        if (!ignore && err.name !== 'CanceledError' && err.code !== 'ERR_CANCELED') {
          setError(getApiErrorMessage(err, 'Could not load book details.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadBook();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id]);

  if (loading) {
    return (
      <div className="loading-state" role="status">
        Loading book details...
      </div>
    );
  }

  if (error || !book) {
    return (
      <div>
        <AlertBanner variant="error" title="Unable to display book:">
          {error || 'Book not found.'}
        </AlertBanner>
        <Link to="/books" className="btn btn--outline">
          Return to catalog
        </Link>
      </div>
    );
  }

  const currentFormatEntry = book.formats.find((entry) => entry.format === selectedFormat);
  const maxCopies = currentFormatEntry ? Math.min(currentFormatEntry.availableCopies, 20) : 0;

  function handleFormatChange(formatName) {
    setSelectedFormat(formatName);
    setQuantity(1);
    setFeedback(null);
  }

  async function handleAddToCart(event) {
    event.preventDefault();
    if (!currentFormatEntry || maxCopies <= 0) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      await addToCart({
        book,
        format: selectedFormat,
        quantity,
      });
      setFeedback({
        variant: 'success',
        message: `Added ${quantity} × "${book.title}" (${selectedFormat}) to your rental cart.`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: getApiErrorMessage(err, 'Could not add this book to your cart.'),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="book-detail-title">
      <div className="breadcrumb">
        <Link to="/books">&larr; Back to catalog</Link>
      </div>

      <div className="panel book-detail">
        <div>
          {book.coverUrl ? (
            <img
              src={book.coverUrl}
              alt={`Cover of ${book.title}`}
              className="book-detail__cover"
              width="300"
              height="420"
            />
          ) : (
            <div className="empty-state">No cover available</div>
          )}
        </div>

        <div>
          <p className="book-detail__meta">{book.category}</p>
          <h1 id="book-detail-title">{book.title}</h1>
          <p className="book-detail__author">by {book.author}</p>

          <p className="book-detail__description">{book.description}</p>

          <div className="rental-box__summary">
            Rental fee: <strong>{book.rentalFeeFormatted}</strong> per copy &middot; Rental
            period: <strong>{book.rentalPeriodDays} days</strong>
          </div>

          {feedback && (
            <AlertBanner variant={feedback.variant}>
              {feedback.message}{' '}
              {feedback.variant === 'success' && <Link to="/cart">View rental cart</Link>}
            </AlertBanner>
          )}

          <form onSubmit={handleAddToCart}>
            <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 700, marginBottom: '0.6rem', fontSize: '0.95rem' }}>
                Select format
              </legend>

              <div className="format-options">
                {book.formats.map((entry) => {
                  const isSelected = entry.format === selectedFormat;
                  const outOfStock = entry.availableCopies <= 0;

                  return (
                    <button
                      key={entry.format}
                      type="button"
                      className={`format-option${isSelected ? ' format-option--selected' : ''}`}
                      disabled={outOfStock}
                      aria-pressed={isSelected}
                      onClick={() => handleFormatChange(entry.format)}
                    >
                      <span className="format-option__name">{entry.format}</span>
                      <span className="format-option__stock">
                        {outOfStock
                          ? 'Out of stock'
                          : `${entry.availableCopies} ${
                              entry.availableCopies === 1 ? 'copy' : 'copies'
                            } available`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="rental-box">
              <div className="field" style={{ width: '120px' }}>
                <label htmlFor="book-quantity">Quantity</label>
                <input
                  id="book-quantity"
                  type="number"
                  min={1}
                  max={Math.max(1, maxCopies)}
                  value={quantity}
                  disabled={maxCopies <= 0 || submitting}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    if (Number.isInteger(parsed)) {
                      setQuantity(Math.min(Math.max(1, parsed), maxCopies));
                    }
                  }}
                />
              </div>

              <button
                type="submit"
                className="btn btn--primary"
                disabled={maxCopies <= 0 || submitting}
              >
                {submitting
                  ? 'Adding...'
                  : maxCopies <= 0
                    ? 'Currently Unavailable'
                    : 'Add to Rental Cart'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
