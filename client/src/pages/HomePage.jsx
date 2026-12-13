import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchBooks } from '../services/bookService';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../utils/formatters';
import BookCard from '../components/BookCard';
import AlertBanner from '../components/AlertBanner';

const BROWSE_CATEGORIES = [
  {
    name: 'Fiction',
    note: 'Classics, speculative worlds, and literary novels',
  },
  {
    name: 'Non-Fiction',
    note: 'History, design, science, and biography',
  },
  {
    name: 'Academic',
    note: 'Software engineering, algorithms, and systems',
  },
  {
    name: 'Comics',
    note: 'Graphic novels and collected sequential editions',
  },
];

export default function HomePage() {
  const { user, isAuthenticated, logout } = useAuth();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    async function loadFeatured() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchBooks(
          { availability: 'available', page: 1, limit: 8 },
          controller.signal
        );
        if (!ignore) {
          setBooks(data.books);
        }
      } catch (err) {
        if (!ignore && err.name !== 'CanceledError' && err.code !== 'ERR_CANCELED') {
          setError(getApiErrorMessage(err, 'Could not load featured books.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadFeatured();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, []);

  const heroCovers = books.filter((book) => book.coverUrl).slice(0, 6);
  const featuredBooks = books.slice(0, 8);

  return (
    <div className="home-page">
      <section className="hero-editorial" aria-labelledby="home-hero-heading">
        <div className="hero-editorial__copy">
          <p className="hero-editorial__kicker">Booklane Lending Library</p>
          <h1 id="home-hero-heading" className="hero-editorial__title">
            Your next great read.
          </h1>
          <p className="hero-editorial__lead">
            Borrow hardcover, paperback, and e-book editions for 14 days at a flat LKR 150 rental
            fee.
          </p>

          <div className="hero-editorial__actions">
            <Link to="/books" className="btn btn--primary">
              Browse Books
            </Link>
            {isAuthenticated ? (
              <Link to="/rentals" className="btn btn--outline">
                My Rentals
              </Link>
            ) : (
              <Link to="/register" className="btn btn--outline">
                Register
              </Link>
            )}
          </div>

          <div className="hero-editorial__account">
            {isAuthenticated ? (
              <>
                <span>
                  Signed in as <strong>{user.name}</strong>.
                </span>{' '}
                <Link to="/cart">View cart</Link> &middot;{' '}
                <button type="button" className="text-link-btn" onClick={logout}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                Already a member? <Link to="/login">Sign in</Link> to sync your cart and checkout.
              </>
            )}
          </div>
        </div>

        <div className="hero-shelf" aria-label="Selected books from the catalog">
          {loading ? (
            <div className="hero-shelf__placeholder" role="status">
              Loading shelf...
            </div>
          ) : (
            heroCovers.map((book, index) => (
              <Link
                key={book.id}
                to={`/books/${book.id}`}
                className={`hero-shelf__item hero-shelf__item--${index + 1}`}
                aria-label={`${book.title} by ${book.author}`}
              >
                <img
                  src={book.coverUrl}
                  alt={`Cover of ${book.title}`}
                  className="hero-shelf__cover"
                  loading="eager"
                />
              </Link>
            ))
          )}
        </div>
      </section>

      <section className="home-section" aria-labelledby="categories-heading">
        <div className="home-section__header">
          <h2 id="categories-heading">Browse by Category</h2>
          <Link to="/books" className="home-section__more">
            Full catalog &rarr;
          </Link>
        </div>

        <nav className="category-strip" aria-label="Book categories">
          {BROWSE_CATEGORIES.map((item) => (
            <Link
              key={item.name}
              to={`/books?category=${encodeURIComponent(item.name)}`}
              className="category-tile"
            >
              <span className="category-tile__name">{item.name}</span>
              <span className="category-tile__note">{item.note}</span>
            </Link>
          ))}
        </nav>
      </section>

      <section className="home-section" aria-labelledby="featured-heading">
        <div className="home-section__header">
          <h2 id="featured-heading">Featured Books</h2>
          <Link to="/books" className="home-section__more">
            Browse all books &rarr;
          </Link>
        </div>

        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        {loading ? (
          <div className="loading-state" role="status">
            Loading featured books...
          </div>
        ) : featuredBooks.length === 0 ? (
          <div className="empty-state">
            <p>No books are currently available on the shelves.</p>
          </div>
        ) : (
          <div className="book-grid">
            {featuredBooks.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
