import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { fetchRentalById } from '../services/rentalService';
import { formatDisplayDate, getApiErrorMessage } from '../utils/formatters';
import AlertBanner from '../components/AlertBanner';

export default function OrderConfirmationPage() {
  const { id } = useParams();
  const location = useLocation();

  const [order, setOrder] = useState(location.state?.order || null);
  const [emailDelivery] = useState(location.state?.emailDelivery || null);
  const [loading, setLoading] = useState(!location.state?.order);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (order && order.id === id) return;

    const controller = new AbortController();
    let ignore = false;

    async function loadOrder() {
      setLoading(true);
      setError(null);
      try {
        const fetched = await fetchRentalById(id, controller.signal);
        if (!ignore) {
          setOrder(fetched);
        }
      } catch (err) {
        if (!ignore && err.name !== 'CanceledError' && err.code !== 'ERR_CANCELED') {
          setError(getApiErrorMessage(err, 'Could not load rental order details.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadOrder();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id, order]);

  if (loading) {
    return (
      <div className="loading-state" role="status">
        Loading rental confirmation...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div>
        <AlertBanner variant="error">{error || 'Rental order not found.'}</AlertBanner>
        <Link to="/rentals" className="btn btn--outline">
          View My Rentals
        </Link>
      </div>
    );
  }

  const effectiveEmailStatus = emailDelivery?.status || order.emailStatus;

  return (
    <section aria-labelledby="confirmation-heading">
      <div className="page-header">
        <div>
          <h1 id="confirmation-heading">Rental Order Confirmed</h1>
          <p className="page-header__subtitle">
            Reference: <strong>{order.orderNumber}</strong>
          </p>
        </div>
        <span className="status-badge status-badge--confirmed">{order.status}</span>
      </div>

      {effectiveEmailStatus === 'SENT' && (
        <AlertBanner variant="success" title="Confirmation email sent.">
          A summary of your rental and due date has been dispatched.
          {emailDelivery?.previewUrl && (
            <>
              {' '}
              <a href={emailDelivery.previewUrl} target="_blank" rel="noreferrer">
                View Ethereal test preview
              </a>
            </>
          )}
        </AlertBanner>
      )}

      {effectiveEmailStatus === 'FAILED' && (
        <AlertBanner variant="warning" title="Order saved, email delivery failed.">
          Your books are reserved and your rental is confirmed, but we could not deliver the
          confirmation email right now. Please save your order reference above.
        </AlertBanner>
      )}

      <div className="panel" style={{ marginBottom: '1.5rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
          }}
        >
          <div>
            <div className="field__hint">Order ID</div>
            <strong>{order.orderNumber}</strong>
          </div>
          <div>
            <div className="field__hint">Rental Date</div>
            <strong>{formatDisplayDate(order.orderDate)}</strong>
          </div>
          <div>
            <div className="field__hint">Due Date (14 Days)</div>
            <strong>{formatDisplayDate(order.dueDate)}</strong>
          </div>
          <div>
            <div className="field__hint">Total Rental Fee</div>
            <strong style={{ color: 'var(--color-accent)' }}>{order.totalFeeFormatted}</strong>
          </div>
        </div>
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th>Book Title</th>
            <th>Format</th>
            <th className="num">Quantity</th>
            <th className="num">Fee / Copy</th>
            <th className="num">Line Total</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, idx) => (
            <tr key={`${item.bookId}-${item.format}-${idx}`}>
              <td>
                <strong>{item.title}</strong>
                <div className="field__hint">{item.author}</div>
              </td>
              <td>{item.format}</td>
              <td className="num">{item.quantity}</td>
              <td className="num">{item.rentalFeeFormatted}</td>
              <td className="num">{item.lineTotalFormatted}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
        <Link to="/books" className="btn btn--primary">
          Browse More Books
        </Link>
        <Link to="/rentals" className="btn btn--outline">
          View Rental History
        </Link>
      </div>
    </section>
  );
}
