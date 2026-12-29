import { useCallback, useEffect, useState } from 'react';
import { api, connectSocket, disconnectSocket, getErrorMessage, socket } from './api';

const CATEGORIES = ['Broken Streetlight', 'Noise Complaint', 'Garbage / Drainage', 'Safety / Tanod Help'];

function loadStoredUser() {
  try {
    const raw = localStorage.getItem('bt_user');
    return raw && localStorage.getItem('bt_token') ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function formatDate(value) {
  return new Date(value).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function upsertById(list, item) {
  const exists = list.some((entry) => entry._id === item._id);
  return exists ? list.map((entry) => (entry._id === item._id ? item : entry)) : [item, ...list];
}

/* ---------- Auth ---------- */

function AuthCard({ onAuthenticated }) {
  const [tab, setTab] = useState('resident');
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', email: '', password: '', purok: 'Purok 1', phone: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isRegister = tab === 'resident' && mode === 'register';

  function update(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  function switchTab(nextTab) {
    setTab(nextTab);
    setMode('login');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = isRegister
        ? await api.post('/auth/register', form)
        : await api.post('/auth/login', { email: form.email, password: form.password, role: tab });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand">
          <img src="/pwa-192x192.png" alt="" className="brand-logo" width="56" height="56" />
          <div>
            <h1>Barangay Track</h1>
            <p className="muted">Report problems. Get updates. Stay safe.</p>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Choose account type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'resident'}
            className={tab === 'resident' ? 'tab active' : 'tab'}
            onClick={() => switchTab('resident')}
          >
            Resident
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'admin'}
            className={tab === 'admin' ? 'tab active' : 'tab'}
            onClick={() => switchTab('admin')}
          >
            Barangay Staff
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form">
          <h2>{isRegister ? 'Create a resident account' : tab === 'admin' ? 'Staff login' : 'Resident login'}</h2>

          {isRegister && (
            <>
              <label>
                Full name
                <input required maxLength={100} value={form.fullName} onChange={update('fullName')} autoComplete="name" />
              </label>
              <div className="row">
                <label>
                  Purok
                  <input required maxLength={60} value={form.purok} onChange={update('purok')} />
                </label>
                <label>
                  Phone (optional)
                  <input type="tel" maxLength={30} value={form.phone} onChange={update('phone')} autoComplete="tel" />
                </label>
              </div>
            </>
          )}

          <label>
            Email
            <input type="email" required value={form.email} onChange={update('email')} autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              value={form.password}
              onChange={update('password')}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
            />
          </label>

          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
          </button>
        </form>

        {tab === 'resident' ? (
          <p className="switch-mode">
            {isRegister ? 'Already have an account?' : 'New resident?'}{' '}
            <button type="button" className="link" onClick={() => setMode(isRegister ? 'login' : 'register')}>
              {isRegister ? 'Log in' : 'Create an account'}
            </button>
          </p>
        ) : (
          <p className="switch-mode muted">Staff accounts are created by the barangay office.</p>
        )}
      </div>
    </main>
  );
}

/* ---------- Shared pieces ---------- */

function Header({ user, connected, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand compact">
          <img src="/pwa-192x192.png" alt="" className="brand-logo" width="40" height="40" />
          <div>
            <p className="brand-name">Barangay Track</p>
            <p className="muted small">
              {user.role === 'admin' ? 'Barangay Staff Portal' : 'Resident Portal'} · {user.fullName}
            </p>
          </div>
        </div>
        <div className="topbar-actions">
          <span className={connected ? 'live on' : 'live'} aria-live="polite">
            <span className="dot" aria-hidden="true" />
            {connected ? 'Live' : 'Reconnecting'}
          </span>
          <button type="button" className="btn btn-ghost" onClick={onLogout}>
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}

function StatusBadge({ status }) {
  const tone = status === 'Resolved' ? 'resolved' : status === 'In Progress' ? 'progress' : 'submitted';
  return <span className={`badge badge-${tone}`}>{status}</span>;
}

function IncidentCard({ incident, showResident, children }) {
  return (
    <li className="incident">
      <div className="incident-head">
        <h3>{incident.category}</h3>
        <StatusBadge status={incident.status} />
      </div>
      <p className="incident-desc">{incident.description}</p>
      <dl className="meta">
        <div>
          <dt>Location</dt>
          <dd>{incident.location}</dd>
        </div>
        {showResident && (
          <div>
            <dt>Reported by</dt>
            <dd>{incident.residentName}</dd>
          </div>
        )}
        <div>
          <dt>Assigned</dt>
          <dd>{incident.assignedTanod}</dd>
        </div>
        <div>
          <dt>Reported</dt>
          <dd>{formatDate(incident.createdAt)}</dd>
        </div>
      </dl>
      {children}
    </li>
  );
}

function NotificationFeed({ notifications }) {
  return (
    <section className="card" aria-labelledby="feed-title">
      <h2 id="feed-title">Live updates</h2>
      {notifications.length === 0 ? (
        <p className="empty">No updates yet. New announcements will appear here instantly.</p>
      ) : (
        <ul className="feed" aria-live="polite">
          {notifications.map((note) => (
            <li key={note._id} className={`note note-${note.type}`}>
              <div className="note-head">
                <span className="note-type">
                  {note.type === 'advisory' ? 'Announcement' : note.type === 'status' ? 'Status update' : 'New report'}
                </span>
                <time dateTime={note.createdAt}>{formatDate(note.createdAt)}</time>
              </div>
              <p className="note-title">{note.title}</p>
              <p className="note-msg">{note.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Resident ---------- */

function ReportForm({ defaultLocation }) {
  const [form, setForm] = useState({ category: CATEGORIES[0], location: defaultLocation, description: '' });
  const [status, setStatus] = useState({ error: '', success: '' });
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setStatus({ error: '', success: '' });
    try {
      await api.post('/incidents', form);
      setForm((prev) => ({ ...prev, description: '' }));
      setStatus({ error: '', success: 'Report sent! The barangay office has been notified.' });
    } catch (err) {
      setStatus({ error: getErrorMessage(err), success: '' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-labelledby="report-title">
      <h2 id="report-title">Report a problem</h2>
      <form onSubmit={handleSubmit} className="form">
        <label>
          What kind of problem?
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <label>
          Where is it? (Purok / street / landmark)
          <input
            required
            maxLength={120}
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </label>
        <label>
          Tell us what happened
          <textarea
            required
            rows={4}
            maxLength={1000}
            placeholder="Example: The streetlight near the chapel has been off for 3 nights."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        {status.error && (
          <p className="alert" role="alert">
            {status.error}
          </p>
        )}
        {status.success && (
          <p className="success" role="status">
            {status.success}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Sending...' : 'Send report'}
        </button>
      </form>
    </section>
  );
}

function ResidentPortal({ user, incidents, notifications }) {
  return (
    <div className="grid">
      <div className="stack">
        <ReportForm defaultLocation={user.purok || ''} />
        <section className="card" aria-labelledby="mine-title">
          <h2 id="mine-title">My reports</h2>
          {incidents.length === 0 ? (
            <p className="empty">You have not sent any reports yet.</p>
          ) : (
            <ul className="incident-list">
              {incidents.map((incident) => (
                <IncidentCard key={incident._id} incident={incident} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <NotificationFeed notifications={notifications} />
    </div>
  );
}

/* ---------- Admin ---------- */

function BroadcastForm() {
  const [form, setForm] = useState({ title: '', message: '' });
  const [status, setStatus] = useState({ error: '', success: '' });
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setStatus({ error: '', success: '' });
    try {
      await api.post('/notifications/broadcast', form);
      setForm({ title: '', message: '' });
      setStatus({ error: '', success: 'Announcement sent to everyone.' });
    } catch (err) {
      setStatus({ error: getErrorMessage(err), success: '' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-labelledby="broadcast-title">
      <h2 id="broadcast-title">Send an announcement</h2>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Title
          <input
            required
            maxLength={100}
            placeholder="Example: Water interruption tomorrow"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Message
          <textarea
            required
            rows={3}
            maxLength={1000}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
          />
        </label>
        {status.error && (
          <p className="alert" role="alert">
            {status.error}
          </p>
        )}
        {status.success && (
          <p className="success" role="status">
            {status.success}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Sending...' : 'Broadcast to all residents'}
        </button>
      </form>
    </section>
  );
}

function AdminPortal({ incidents, notifications }) {
  const [filter, setFilter] = useState('All');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const counts = {
    All: incidents.length,
    Submitted: incidents.filter((i) => i.status === 'Submitted').length,
    'In Progress': incidents.filter((i) => i.status === 'In Progress').length,
    Resolved: incidents.filter((i) => i.status === 'Resolved').length,
  };
  const visible = filter === 'All' ? incidents : incidents.filter((i) => i.status === filter);

  async function updateIncident(id, updates) {
    setBusyId(id);
    setError('');
    try {
      await api.patch(`/incidents/${id}`, updates);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid">
      <div className="stack">
        <section className="card" aria-labelledby="all-title">
          <div className="card-head">
            <h2 id="all-title">Resident reports</h2>
          </div>
          <div className="filters" role="group" aria-label="Filter reports by status">
            {Object.keys(counts).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                className={filter === key ? 'chip active' : 'chip'}
                onClick={() => setFilter(key)}
              >
                {key} <span className="chip-count">{counts[key]}</span>
              </button>
            ))}
          </div>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          {visible.length === 0 ? (
            <p className="empty">No reports here right now.</p>
          ) : (
            <ul className="incident-list">
              {visible.map((incident) => (
                <IncidentCard key={incident._id} incident={incident} showResident>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busyId === incident._id || incident.status !== 'Submitted'}
                      onClick={() =>
                        updateIncident(incident._id, { status: 'In Progress', assignedTanod: 'Tanod Team A' })
                      }
                    >
                      Mark In Progress
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busyId === incident._id || incident.status === 'Resolved'}
                      onClick={() => updateIncident(incident._id, { status: 'Resolved' })}
                    >
                      Mark Resolved
                    </button>
                  </div>
                </IncidentCard>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="stack">
        <BroadcastForm />
        <NotificationFeed notifications={notifications} />
      </div>
    </div>
  );
}

/* ---------- App ---------- */

export default function App() {
  const [user, setUser] = useState(loadStoredUser);
  const [incidents, setIncidents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);
  const [loadError, setLoadError] = useState('');

  const handleAuthenticated = (token, nextUser) => {
    localStorage.setItem('bt_token', token);
    localStorage.setItem('bt_user', JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const handleLogout = useCallback(() => {
    localStorage.removeItem('bt_token');
    localStorage.removeItem('bt_user');
    disconnectSocket();
    setUser(null);
    setIncidents([]);
    setNotifications([]);
  }, []);

  useEffect(() => {
    window.addEventListener('bt:session-expired', handleLogout);
    return () => window.removeEventListener('bt:session-expired', handleLogout);
  }, [handleLogout]);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    Promise.all([api.get('/incidents'), api.get('/notifications')])
      .then(([incidentRes, notificationRes]) => {
        if (cancelled) return;
        setIncidents(incidentRes.data);
        setNotifications(notificationRes.data);
        setLoadError('');
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err));
      });

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onIncidentCreated = (incident) => setIncidents((prev) => upsertById(prev, incident));
    const onIncidentUpdated = (incident) => setIncidents((prev) => upsertById(prev, incident));
    const onNotification = (note) => setNotifications((prev) => upsertById(prev, note).slice(0, 50));

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('incident:created', onIncidentCreated);
    socket.on('incident:updated', onIncidentUpdated);
    socket.on('notification:new', onNotification);
    connectSocket(localStorage.getItem('bt_token'));

    return () => {
      cancelled = true;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('incident:created', onIncidentCreated);
      socket.off('incident:updated', onIncidentUpdated);
      socket.off('notification:new', onNotification);
      disconnectSocket();
    };
  }, [user]);

  if (!user) return <AuthCard onAuthenticated={handleAuthenticated} />;

  return (
    <>
      <Header user={user} connected={connected} onLogout={handleLogout} />
      <main className="container">
        {loadError && (
          <p className="alert" role="alert">
            {loadError}
          </p>
        )}
        {user.role === 'admin' ? (
          <AdminPortal incidents={incidents} notifications={notifications} />
        ) : (
          <ResidentPortal user={user} incidents={incidents} notifications={notifications} />
        )}
      </main>
    </>
  );
}
