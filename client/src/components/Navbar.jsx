import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="site-brand">
          Book<span className="site-brand__accent">lane</span>
        </Link>

        <nav className="site-nav" aria-label="Primary navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
            }
          >
            Home
          </NavLink>

          <NavLink
            to="/books"
            className={({ isActive }) =>
              `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
            }
          >
            Browse Books
          </NavLink>

          <NavLink
            to="/cart"
            className={({ isActive }) =>
              `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
            }
          >
            Cart
            {cart.totalQuantity > 0 && (
              <span
                className="site-nav__badge"
                aria-label={`${cart.totalQuantity} ${cart.totalQuantity === 1 ? 'item' : 'items'} in cart`}
              >
                {cart.totalQuantity}
              </span>
            )}
          </NavLink>

          {isAuthenticated ? (
            <>
              <NavLink
                to="/rentals"
                className={({ isActive }) =>
                  `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
                }
              >
                My Rentals
              </NavLink>
              <span className="site-nav__user">{user.name}</span>
              <button type="button" className="btn btn--nav" onClick={handleLogout}>
                Sign Out
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
                }
              >
                Sign In
              </NavLink>
              <NavLink
                to="/register"
                className={({ isActive }) =>
                  `site-nav__link${isActive ? ' site-nav__link--active' : ''}`
                }
              >
                Register
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
