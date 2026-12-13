import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchBooks } from '../services/bookService';
import { useDebounce } from '../hooks/useDebounce';
import { getApiErrorMessage } from '../utils/formatters';
import BookCard from '../components/BookCard';
import Pagination from '../components/Pagination';
import AlertBanner from '../components/AlertBanner';

const CATEGORIES = ['Fiction', 'Non-Fiction', 'Academic', 'Comics'];
const FORMATS = ['Hardcover', 'Paperback', 'E-Book'];
const PAGE_SIZE = 12;

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const format = searchParams.get('format') || '';
  const availability = searchParams.get('availability') || 'all';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedSearch = useDebounce(searchInput, 300);

  const [books, setBooks] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalBooks: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Sync debounced search text into URL query parameters.
  useEffect(() => {
    const currentUrlSearch = searchParams.get('search') || '';
    if (debouncedSearch.trim() === currentUrlSearch) return;

    const next = new URLSearchParams(searchParams);
    if (debouncedSearch.trim()) {
      next.set('search', debouncedSearch.trim());
    } else {
      next.delete('search');
    }
    next.set('page', '1');
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, searchParams, setSearchParams]);

  // Fetch catalog whenever URL query parameters change, aborting superseded requests.
  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    async function loadCatalog() {
      setLoading(true);
      setError(null);

      try {
        const data = await fetchBooks(
          {
            search: searchParams.get('search') || '',
            category,
            format,
            availability,
            page,
            limit: PAGE_SIZE,
          },
          controller.signal
        );

        if (!ignore) {
          setBooks(data.books);
          setPagination(data.pagination);
        }
      } catch (err) {
        if (!ignore && err.name !== 'CanceledError' && err.code !== 'ERR_CANCELED') {
          setError(getApiErrorMessage(err, 'Failed to load the book catalog.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCatalog();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [searchParams, category, format, availability, page]);

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value && value !== 'all') {
      next.set(key, value);
    } else if (key === 'availability' && value === 'all') {
      next.delete(key);
    } else {
      next.delete(key);
    }
    next.set('page', '1');
    setSearchParams(next);
  }

  function handlePageChange(nextPage) {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleResetFilters() {
    setSearchInput('');
    setSearchParams({});
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() || category || format || availability === 'available'
  );

  return (
    <section aria-labelledby="catalog-heading">
      <div className="page-header">
        <div>
          <h1 id="catalog-heading">Library Catalog</h1>
          <p className="page-header__subtitle">
            Search titles, authors, and available editions.
          </p>
        </div>
      </div>

      <form
        className="filter-bar"
        onSubmit={(event) => event.preventDefault()}
        aria-label="Search and filter books"
      >
        <div className="field">
          <label htmlFor="catalog-search">Search books</label>
          <input
            id="catalog-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Title, author, or topic..."
            maxLength={100}
          />
        </div>

        <div className="field">
          <label htmlFor="catalog-category">Category</label>
          <select
            id="catalog-category"
            value={category}
            onChange={(event) => updateFilter('category', event.target.value)}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="catalog-format">Format</label>
          <select
            id="catalog-format"
            value={format}
            onChange={(event) => updateFilter('format', event.target.value)}
          >
            <option value="">All formats</option>
            {FORMATS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="catalog-availability">Availability</label>
          <select
            id="catalog-availability"
            value={availability}
            onChange={(event) => updateFilter('availability', event.target.value)}
          >
            <option value="all">All books</option>
            <option value="available">Available only</option>
          </select>
        </div>

        <button
          type="button"
          className="btn btn--outline"
          disabled={!hasActiveFilters}
          onClick={handleResetFilters}
        >
          Clear
        </button>
      </form>

      {error && (
        <AlertBanner variant="error" title="Catalog error:">
          {error}
        </AlertBanner>
      )}

      {!loading && !error && (
        <div className="catalog-meta" aria-live="polite">
          <span>
            Showing {books.length} of {pagination.totalBooks}{' '}
            {pagination.totalBooks === 1 ? 'book' : 'books'}
          </span>
          {pagination.totalPages > 0 && (
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
          )}
        </div>
      )}

      {loading ? (
        <div className="loading-state" role="status">
          Loading books from catalog...
        </div>
      ) : books.length === 0 ? (
        <div className="empty-state">
          <h2>No matching books found</h2>
          <p>Try adjusting your search keywords or clearing one of the active filters.</p>
          {hasActiveFilters && (
            <button type="button" className="btn btn--primary" onClick={handleResetFilters}>
              Reset all filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="book-grid">
            {books.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </section>
  );
}
