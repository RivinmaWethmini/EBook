export default function AlertBanner({ variant = 'info', title, children, onDismiss }) {
  const role = variant === 'error' ? 'alert' : 'status';

  return (
    <div className={`alert alert--${variant}`} role={role}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
        <div>
          {title && <strong>{title} </strong>}
          {children}
        </div>
        {onDismiss && (
          <button
            type="button"
            className="btn btn--outline"
            style={{ padding: '0.15rem 0.55rem', fontSize: '0.8rem', alignSelf: 'flex-start' }}
            onClick={onDismiss}
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
