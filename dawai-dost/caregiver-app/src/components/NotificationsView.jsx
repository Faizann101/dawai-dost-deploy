import React, { useState } from 'react';
import { AlertsNavIcon, StatusIcon } from '../icons';
import { formatRelativeTime } from '../utils/format';

export function NotificationsView({
  notifications,
  onToggleRead,
  onMarkAllRead,
}) {
  const [filter, setFilter] = useState('all');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible = notifications.filter((n) => (filter === 'unread' ? !n.read : true));

  return (
    <div className="cg-page" data-testid="notifications-view">
      <div className="cg-page-head">
        <h2>Alerts</h2>
        <button
          type="button"
          className="cg-chip-btn"
          disabled={unreadCount === 0}
          onClick={onMarkAllRead}
          data-testid="mark-all-read-btn"
        >
          Mark all read ({unreadCount})
        </button>
      </div>

      <div className="cg-pill-row">
        <button
          type="button"
          className={`cg-filter-pill ${filter === 'all' ? 'is-active' : ''}`}
          onClick={() => setFilter('all')}
          data-testid="notif-filter-all"
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          className={`cg-filter-pill ${filter === 'unread' ? 'is-active' : ''}`}
          onClick={() => setFilter('unread')}
          data-testid="notif-filter-unread"
        >
          Unread ({unreadCount})
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="cg-glass cg-card cg-empty-box" data-testid="notifications-empty-state">
          <AlertsNavIcon size={22} />
          <span>{filter === 'unread' ? 'No unread alerts.' : 'No alerts yet.'}</span>
        </div>
      ) : (
        <div className="cg-notif-list">
          {visible.map((item) => {
            const iconStatus =
              item.severity === 'warning'
                ? 'missed'
                : item.severity === 'success'
                ? 'taken'
                : 'unconfirmed';

            return (
              <article
                key={item.id}
                className={`cg-glass cg-notif-card sev-${item.severity} ${item.read ? 'is-read' : 'is-unread'}`}
                data-testid={`notif-card-${item.id}`}
              >
                <StatusIcon status={iconStatus} size={22} />

                <div className="cg-notif-body">
                  <div className="cg-row-between">
                    <div className="cg-row-gap">
                      {!item.read && <span className="cg-unread-dot" aria-label="Unread" />}
                      <strong>{item.title}</strong>
                    </div>
                    <small className="cg-muted">{formatRelativeTime(item.createdAt)}</small>
                  </div>
                  <p>{item.message}</p>
                  <div className="cg-row-between">
                    <span />
                    <button
                      type="button"
                      className="cg-chip-btn"
                      onClick={() => onToggleRead(item.id, !item.read)}
                      data-testid={`notif-toggle-${item.id}`}
                    >
                      {item.read ? 'Mark unread' : 'Mark read'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
