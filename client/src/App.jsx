import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";
import { api, json, BASE } from "./api";
import AuthPanel from "./AuthPanel";
import ReportForm from "./ReportForm";
import RainBanner from "./RainBanner";

const COLORS = { shortage: "#e67e22", leakage: "#1e88c8", flooding: "#7c4dbe" };
const LABELS = { all: "All reports", shortage: "Shortage", leakage: "Leakage", flooding: "Flooding" };

function Picker({ spot, onPick }) {
  const [hoverSpot, setHoverSpot] = useState(null);
  const map = useMap();

  useMapEvents({
    mousemove: (e) => setHoverSpot(e.latlng),
    mouseout: (e) => {
      const nextTarget = e.originalEvent?.relatedTarget;
      if (!nextTarget || !map.getContainer().contains(nextTarget)) setHoverSpot(null);
    },
    click: (e) => {
      setHoverSpot(null);
      onPick(e.latlng);
    },
  });

  const cursor = hoverSpot || spot;
  return cursor && (
    <CircleMarker center={cursor} radius={hoverSpot ? 9 : 10}
      interactive={false}
      pathOptions={{ color: "#e53935", fillColor: "#e53935", fillOpacity: hoverSpot ? 0.72 : 0.9, weight: 2 }} />
  );
}

function RatingPrompt({ report, userToken, onRated }) {
  const [stars, setStars] = useState(report.myRating || 0);
  const [busy, setBusy] = useState(false);
  const [ratingError, setRatingError] = useState("");

  async function submitRating() {
    if (!stars || busy) return;
    setBusy(true);
    setRatingError("");
    try {
      await api(`/reports/${report._id}/ratings`, json("POST", { stars }, userToken));
      onRated();
    } catch (err) {
      setRatingError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rating-prompt">
      <div>
        <strong>{report.myRating ? "Thanks for rating this resolution" : "Was this resolved satisfactorily?"}</strong>
        <small>{report.ratingCount || 0} community rating{report.ratingCount === 1 ? "" : "s"}</small>
      </div>
      <div className="rating-stars" role="group" aria-label={`Rate resolution for ${report.area}`}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button key={value} type="button" aria-label={`${value} star${value === 1 ? "" : "s"}`}
            aria-pressed={stars === value} onClick={() => setStars(value)}>
            {stars >= value ? "★" : "☆"}
          </button>
        ))}
      </div>
      <button type="button" className="rating-submit" disabled={!stars || busy} onClick={submitRating}>
        {busy ? "Sending..." : report.myRating ? "Update rating" : "Send rating"}
      </button>
      {ratingError && <p className="rating-error" role="alert">{ratingError}</p>}
    </div>
  );
}

function AdminRatingSummary({ ratings }) {
  const average = ratings.length
    ? (ratings.reduce((total, rating) => total + rating.stars, 0) / ratings.length).toFixed(1)
    : "—";
  return (
    <div className="admin-rating-summary">
      <strong>Ratings: {average} / 5 ({ratings.length})</strong>
      {ratings.length > 0 && (
        <ul>
          {ratings.map((rating) => (
            <li key={`${rating.email}-${rating.createdAt}`}>
              {rating.stars} star{rating.stars === 1 ? "" : "s"} · {rating.email} · {new Date(rating.createdAt).toLocaleDateString()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function App() {
  const [reports, setReports] = useState([]);
  const [spot, setSpot] = useState(null);
  const [filter, setFilter] = useState("all");
  const [token, setToken] = useState("");
  const [userSession, setUserSession] = useState(null);
  const [error, setError] = useState("");
  const [loginError, setLoginError] = useState("");
  const [reportsReady, setReportsReady] = useState(false);
  const [splashElapsed, setSplashElapsed] = useState(false);
  const [mapOffline, setMapOffline] = useState(() => !navigator.onLine);
  const tileErrorCount = useRef(0);

  const load = useCallback(() => {
    const endpoint = token ? "/admin/reports" : userSession ? "/user/reports" : "/reports";
    const activeToken = token || userSession?.token;
    const options = activeToken ? { headers: { Authorization: `Bearer ${activeToken}` } } : {};
    return api(endpoint, options)
    .then((d) => { setReports(d); setError(""); })
    .catch((err) => setError(err.message || "Could not load reports from the API."))
    .finally(() => setReportsReady(true));
  }, [token, userSession]);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const id = setTimeout(() => setSplashElapsed(true), 1300);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      tileErrorCount.current = 0;
      setMapOffline(false);
    };
    const handleOffline = () => setMapOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleTileError = () => {
    tileErrorCount.current += 1;
    if (tileErrorCount.current >= 3) setMapOffline(true);
  };
  const handleTileLoad = () => { tileErrorCount.current = 0; };

  const act = (promise) => promise.then(load).catch((e) => setError(e.message));

  async function login(e) {
    e.preventDefault();
    try {
      const d = await api("/login", json("POST", { password: e.target.password.value }));
      setToken(d.token);
      setUserSession(null);
      setError("");
      setLoginError("");
    } catch (err) { setLoginError(err.message); }
  }

  const shown = reports
    .filter((r) => filter === "all" || r.type === filter)
    .sort((a, b) => (a.status === "resolved") - (b.status === "resolved") || b.voteCount - a.voteCount);
  const open = reports.filter((r) => r.status !== "resolved").length;
  const resolved = reports.length - open;
  const countFor = (type) => type === "all" ? reports.length : reports.filter((r) => r.type === type).length;

  if (!reportsReady || !splashElapsed) {
    return (
      <main className="loading-screen" role="status" aria-live="polite">
        <figure className="loading-portrait loading-portrait-left">
          <img src="/quaid-e-Azam.webp" alt="Portrait of Quaid-e-Azam Muhammad Ali Jinnah" />
          <figcaption><strong>Quaid-e-Azam</strong><span>Founder of Pakistan</span></figcaption>
        </figure>
        <div className="loading-content">
          <span className="loading-kicker">Pakistan · Karachi</span>
          <h1>Water Crises <span>Alert</span></h1>
          <p>Connecting communities to every drop.</p>
          <div className="loading-track" aria-hidden="true"><span /></div>
          <small>Loading live water reports...</small>
        </div>
        <figure className="loading-portrait loading-portrait-right">
          <img src="/Allama%20Iqbal.webp" alt="Portrait of Allama Muhammad Iqbal" />
          <figcaption><strong>Allama Iqbal</strong><span>Poet and philosopher</span></figcaption>
        </figure>
      </main>
    );
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-brand">
          <p className="eyebrow">Karachi Water Watch</p>
          <h1>Water Crises <span>Alert</span></h1>
          <p className="hero-sub">Report water shortages, leakages, and flooding — and track fixes in real time.</p>
          {userSession && <p className="hero-greeting">Welcome {userSession.user.name}</p>}
          <div className="hero-stats">
            <div className="stat"><strong>{open}</strong><span>Open issues</span></div>
            <div className="stat"><strong>{resolved}</strong><span>Resolved</span></div>
            <div className="stat"><strong>{reports.length}</strong><span>Total reports</span></div>
          </div>
        </div>
        <div className="hero-mark">
          <div className="pk-flag-wrap">
            <img src="/pakistan-flag.svg" alt="Flag of Pakistan" className="pk-flag" />
          </div>
          <span className="pk-label">Proudly Pakistan</span>
        </div>
      </header>

      <RainBanner />
      {error && <p className="error" role="alert">{error}</p>}

      <main className="workspace">
        <div className="map-panel">
          <div className="panel-head">
            <div>
              <p className="panel-kicker">Live map</p>
              <h2>Where help is needed</h2>
            </div>
            <p className="panel-hint">Click the map to mark a spot</p>
          </div>
          <MapContainer center={[24.89, 67.08]} zoom={11}
            maxBounds={[[24.6, 66.6], [25.7, 67.7]]} maxBoundsViscosity={1}
            className={`map ${mapOffline ? "map-offline" : ""}`}>
            {!mapOffline && (
              <TileLayer
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution="&copy; OpenStreetMap contributors"
                eventHandlers={{ tileerror: handleTileError, tileload: handleTileLoad }}
              />
            )}
            <Picker spot={spot} onPick={setSpot} />
            {shown.map((r) => (
              <CircleMarker key={r._id} center={[r.lat, r.lng]} radius={8 + Math.min(r.voteCount, 12)}
                pathOptions={{ color: r.status === "resolved" ? "#2e9b6a" : COLORS[r.type], fillColor: r.status === "resolved" ? "#2e9b6a" : COLORS[r.type], fillOpacity: 0.6, weight: 2 }}>
                <Popup>
                  <div className="popup">
                    <strong>{r.area}</strong>
                    <span className="popup-type" style={{ color: COLORS[r.type] }}>{r.type}</span>
                    <p>{r.description}</p>
                    <small>{r.status} · {r.voteCount} votes</small>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
          {mapOffline && (
            <p className="map-offline-notice" role="status">
              Map imagery is unavailable. You can still mark a point and choose an area manually.
              <button type="button" disabled={!navigator.onLine} onClick={() => {
                tileErrorCount.current = 0;
                setMapOffline(false);
              }}>Retry map</button>
            </p>
          )}
          <div className="legend">
            {Object.entries(COLORS).map(([k, c]) => <span key={k} className="legend-item"><i style={{ background: c }} />{LABELS[k]}</span>)}
            <span className="legend-item"><i style={{ background: "#2e9b6a" }} />Resolved</span>
          </div>
        </div>
        {token ? (
          <section className="admin-mode-card" aria-label="Administrator session">
            <p className="panel-kicker">Administrator</p>
            <h2>Full report review</h2>
            <p>Update report statuses and review community ratings below.</p>
          </section>
        ) : userSession ? (
          <div className="user-session-workspace">
            <div className="user-session-bar">
              <span>Signed in as <strong>{userSession.user.name}</strong> · {userSession.user.email}</span>
              <button type="button" onClick={() => setUserSession(null)}>Sign out</button>
            </div>
            <ReportForm spot={spot} setSpot={setSpot} onSaved={load}
              mapOffline={mapOffline} userToken={userSession.token} />
          </div>
        ) : (
          <AuthPanel onAuthenticated={(session) => {
            setToken("");
            setUserSession(session);
            setError("");
          }} />
        )}
      </main>

      <section className="reports">
        <div className="section-head">
          <div>
            <p className="panel-kicker">Community reports</p>
            <h2>Latest issues</h2>
          </div>
          <nav className="filters" aria-label="Filter reports">
            {["all", ...Object.keys(COLORS)].map((t) => (
              <button key={t} className={`filter-btn ${filter === t ? "active" : ""}`} style={filter === t ? { "--active": COLORS[t] || "#0b7a75" } : undefined} onClick={() => setFilter(t)}>
                {LABELS[t]} <span className="count">{countFor(t)}</span>
              </button>
            ))}
          </nav>
        </div>

        {!shown.length && <p className="empty">No reports here yet. Send the first one using the form.</p>}

        <ul className="report-list">
          {shown.map((r) => (
            <li key={r._id} className={`report-card ${r.status === "resolved" ? "is-resolved" : ""}`} style={{ "--type-color": COLORS[r.type] }}>
              <div className="report-main">
                <div className="report-top">
                  <span className="type-pill" style={{ background: `${COLORS[r.type]}18`, color: COLORS[r.type] }}>{r.type}</span>
                  <span className={`status-pill status-${r.status}`}>{r.status}</span>
                </div>
                <h3>{r.area}</h3>
                <p>{r.description}</p>
                <small className="meta">{new Date(r.createdAt).toLocaleString()}</small>
                {r.status === "resolved" && (
                  token
                    ? <AdminRatingSummary ratings={r.ratings || []} />
                    : userSession
                      ? <RatingPrompt report={r} userToken={userSession.token} onRated={load} />
                      : <p className="public-rating-summary">{r.ratingCount || 0} community ratings · Sign in to rate this resolution.</p>
                )}
              </div>
              {r.photo && <img className="report-photo" src={r.photo.startsWith("http") ? r.photo : BASE + r.photo} alt={`${r.type} in ${r.area}`} />}
              <div className="report-actions">
                {userSession && !token ? (
                  <button className="vote-btn" disabled={r.hasVoted}
                    onClick={() => act(api(`/reports/${r._id}/vote`, json("POST", {}, userSession.token)))}>
                    <span className="vote-icon">▲</span> Me too <span className="vote-count">{r.voteCount}</span>
                  </button>
                ) : !token ? (
                  <p className="report-action-note">Sign in to confirm this report.</p>
                ) : null}
                {token && (
                  <label className="status-control">
                    <span>Status</span>
                    <select value={r.status} onChange={(e) => act(api(`/reports/${r._id}`, json("PATCH", { status: e.target.value }, token)))}>
                      <option value="pending">pending</option>
                      <option value="in-progress">in-progress</option>
                      <option value="resolved">resolved</option>
                    </select>
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>

        {token ? (
          <div className="admin-session">
            <p>Administrator session active. Your access expires after 8 hours.</p>
            <button type="button" onClick={() => { setToken(""); setLoginError(""); setError(""); }}>Sign out</button>
          </div>
        ) : (
          <details className="admin">
            <summary>Admin login</summary>
            <p className="admin-help">There is no default password. Use the value configured as <code>ADMIN_PASSWORD</code> by the site administrator.</p>
            <form className="admin-form" onSubmit={login}>
              <input name="password" type="password" placeholder="Admin password" autoComplete="current-password" required onChange={() => setLoginError("")} />
              <button type="submit">Log in</button>
            </form>
            {loginError && <p className="login-error" role="alert">{loginError}</p>}
          </details>
        )}
      </section>
      <footer className="site-footer">
        <div className="nextdel-brand" aria-label="NextDel Solution">
          <span className="nextdel-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M7 24V8l18 16V8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M25 24h-6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </span>
          <span><strong>NextDel Solution</strong><small>Community technology</small></span>
        </div>
        <p>Made by <strong>Mudassir Naveed</strong></p>
      </footer>
    </div>
  );
}
