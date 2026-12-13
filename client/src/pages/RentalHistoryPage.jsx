import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchRentals } from '../services/rentalService';
import { formatDisplayDate, getApiErrorMessage } from '../utils/formatters';
import AlertBanner from '../components/AlertBanner';
import Pagination from '../components/Pagination';

export default function RentalHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 0, totalOrders: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    async function loadOrders() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchRentals({ page, limit: 10 }, controller.signal);
        if (!ignore) {
          setOrders(data.orders);
          setPagination(data.pagination);
        }
      } catch (err) {
        if (!ignore && err.name !== 'CanceledError' && err.code !== 'ERR_CANCELED') {
          setError(getApiErrorMessage(err, 'Failed to load your rental history.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadOrders();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [page]);

  return (
    <section aria-labelledby="rentals-heading">
      <div className="page-header">
        <div>
          <h1 id="rentals-heading">My Rental History</h1>
          <p className="page-header__subtitle">
            View your confirmed book rentals, due dates, and itemized receipts.
          </p>
        </div>
        <Link to="/books" className="btn btn--outline">
          Browse Catalog
        </Link>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="loading-state" role="status">
          Loading rental history...
        </div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <h2>No rentals yet</h2>
          <p>Once you complete a rental checkout, your orders and due dates will appear here.</p>
          <Link to="/books" className="btn btn--primary">
            Explore the Catalog
          </Link>
        </div>
      ) : (
        <>
          <table className="data-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Rental Date</th>
                <th>Due Date</th>
                <th>Books</th>
                <th className="num">Total</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong>{order.orderNumber}</strong>
                  </td>
                  <td>{formatDisplayDate(order.orderDate)}</td>
                  <td>{formatDisplayDate(order.dueDate)}</td>
                  <td>
                    {order.items.map((item) => `${item.title} (${item.format} ×${item.quantity})`).join(', ')}
                  </td>
                  <td className="num">{order.totalFeeFormatted}</td>
                  <td>
                    <Link to={`/orders/${order.id}`}>View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
