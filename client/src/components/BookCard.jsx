import { Link } from 'react-router-dom';

export default function BookCard({ book }) {
  return (
    <article className="book-card">
      <Link to={`/books/${book.id}`} className="book-card__cover-wrap">
        {book.coverUrl ? (
          <img
            src={book.coverUrl}
            alt={`Cover of ${book.title}`}
            className="book-card__cover"
            loading="lazy"
            width="300"
            height="420"
          />
        ) : (
          <div className="empty-state">No cover image</div>
        )}
      </Link>

      <div className="book-card__body">
        <span className="book-card__category">{book.category}</span>
        <h2 className="book-card__title">
          <Link to={`/books/${book.id}`}>{book.title}</Link>
        </h2>
        <p className="book-card__author">{book.author}</p>

        <ul className="book-card__formats" aria-label="Supported formats and stock">
          {book.formats.map((entry) => (
            <li
              key={entry.format}
              className={`format-tag${entry.availableCopies === 0 ? ' format-tag--out' : ''}`}
            >
              {entry.format}: {entry.availableCopies}
            </li>
          ))}
        </ul>

        <div className="book-card__footer">
          <span className="book-card__fee">{book.rentalFeeFormatted}</span>
          {book.inStock ? (
            <Link to={`/books/${book.id}`} className="btn btn--outline">
              Details
            </Link>
          ) : (
            <span className="book-card__status--out">Out of stock</span>
          )}
        </div>
      </div>
    </article>
  );
}
