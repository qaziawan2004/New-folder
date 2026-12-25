import { useEffect, useRef, useState } from "react";
import { api } from "./api";

const AREAS = [
  { name: "Gulshan-e-Iqbal", aliases: ["gulshan", "gulshan iqbal"] },
  { name: "DHA", aliases: ["defence", "defense"] },
  { name: "Mehmoodabad", aliases: ["mehmoda", "mehmoodabad", "mehmood abad"] },
  { name: "Clifton", aliases: [] },
  { name: "Gulistan-e-Jauhar", aliases: ["gulistan jauhar", "jauhar"] },
  { name: "North Nazimabad", aliases: ["north nazimabad"] },
  { name: "Nazimabad", aliases: [] },
  { name: "Korangi", aliases: [] },
  { name: "Malir", aliases: [] },
  { name: "Saddar", aliases: [] },
  { name: "PECHS", aliases: [] },
  { name: "Orangi Town", aliases: ["orangi"] },
  { name: "Lyari", aliases: [] },
  { name: "Landhi", aliases: [] },
  { name: "Federal B Area", aliases: ["fb area", "federal b"] },
  { name: "Bahadurabad", aliases: [] },
];

const CONCERN_GUIDANCE = {
  shortage: {
    label: "No water / shortage",
    reply: "Let's start with a few simple checks:",
    steps: [
      "Check whether nearby homes have the same interruption.",
      "Keep drinking water in clean, covered containers.",
      "Add your area and map pin below so the community can see where help is needed.",
    ],
  },
  leakage: {
    label: "Leaking water line",
    reply: "Please keep yourself safe while reporting the leak:",
    steps: [
      "Stay clear of fast-flowing water and exposed electrical wires.",
      "Only close a nearby valve if it is safe and easy to reach.",
      "Add the area, map pin, and an optional photo below.",
    ],
  },
  flooding: {
    label: "Flooded street",
    reply: "Here are a few safe next steps:",
    steps: [
      "Avoid walking or driving through floodwater.",
      "Stay away from exposed wires and move to higher ground if water is rising.",
      "Add the exact area and map pin below so others can avoid the spot.",
    ],
  },
};

const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
const isInKarachi = ({ lat, lng }) => lat >= 24.6 && lat <= 25.7 && lng >= 66.6 && lng <= 67.7;

export default function ReportForm({ spot, setSpot, onSaved, mapOffline, userToken }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("shortage");
  const [area, setArea] = useState("");
  const [showAreas, setShowAreas] = useState(false);
  const [areaStatus, setAreaStatus] = useState("");
  const areaEdited = useRef(false);
  const lastLookupAt = useRef(0);
  const lastSpot = useRef(null);
  const geocodingUnavailable = useRef(false);
  const previousMapOffline = useRef(mapOffline);

  useEffect(() => {
    if (previousMapOffline.current && !mapOffline) geocodingUnavailable.current = false;
    previousMapOffline.current = mapOffline;
  }, [mapOffline]);

  const suggestions = area.trim()
    ? AREAS.filter(({ name, aliases }) => [name, ...aliases]
      .some((candidate) => normalize(candidate).includes(normalize(area))))
      .slice(0, 6)
    : [];

  useEffect(() => {
    if (!spot) return undefined;

    const controller = new AbortController();
    let timer;
    if (!lastSpot.current || lastSpot.current.lat !== spot.lat || lastSpot.current.lng !== spot.lng) {
      areaEdited.current = false;
      lastSpot.current = spot;
    }

    const lookup = async () => {
      const delay = Math.max(0, 1000 - (Date.now() - lastLookupAt.current));
      await new Promise((resolve) => { timer = setTimeout(resolve, delay); });
      if (controller.signal.aborted || areaEdited.current) return;
      if (!navigator.onLine || mapOffline || geocodingUnavailable.current) {
        setAreaStatus("Area lookup is unavailable. Choose a suggestion or enter the area manually.");
        return;
      }

      setMsg("");
      setAreaStatus("Finding the area name for this map location...");
      lastLookupAt.current = Date.now();
      const params = new URLSearchParams({
        format: "jsonv2",
        lat: String(spot.lat),
        lon: String(spot.lng),
        zoom: "16",
        addressdetails: "1",
      });

      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error(`Area lookup returned ${response.status}.`);
        const result = await response.json();
        const address = result.address || {};
        const areaName = address.neighbourhood || address.suburb || address.city_district
          || address.town || address.village || address.city || address.county;

        if (areaEdited.current) return;
        if (areaName) {
          setArea(areaName);
          setAreaStatus(`Area found: ${areaName}`);
        } else {
          setAreaStatus("Area name not found. Choose a suggestion or enter it manually.");
        }
      } catch (error) {
        if (error.name === "AbortError") return;
        geocodingUnavailable.current = true;
        setAreaStatus("Area lookup is unavailable. Choose a suggestion or enter the area manually.");
      }
    };

    lookup();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mapOffline, spot]);

  const locate = () => {
    setAreaStatus("Getting your location...");
    setMsg("");
    if (!navigator.geolocation) {
      setAreaStatus("");
      setMsg("Location isn't available in this browser. Click the map instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const location = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (!isInKarachi(location)) {
          setAreaStatus("");
          setMsg("Your location is outside the Karachi reporting area. Click the map to choose a Karachi location.");
          return;
        }
        areaEdited.current = false;
        geocodingUnavailable.current = false;
        setArea("");
        setAreaStatus("Finding the area name for your location...");
        setMsg("");
        setSpot(location);
      },
      () => {
        setAreaStatus("");
        setMsg("Couldn't get your location. Click the map instead.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  async function send(e) {
    e.preventDefault();
    if (!spot) return setMsg("Click the map to mark the spot first.");
    const form = e.target;
    const body = new FormData(form);
    body.append("lat", spot.lat);
    body.append("lng", spot.lng);
    setBusy(true);
    try {
      await api("/reports", {
        method: "POST",
        body,
        headers: { Authorization: `Bearer ${userToken}` },
      });
      form.reset();
      setType("shortage");
      setArea("");
      setAreaStatus("");
      setSpot(null);
      setMsg("Report sent. It's on the map now.");
      onSaved();
    } catch (err) {
      setMsg(err.message);
    }
    setBusy(false);
  }

  return (
    <form className="report-form" onSubmit={send}>
      <div className="panel-head">
        <div>
          <p className="panel-kicker">Make a report</p>
          <h2>Report a water problem</h2>
        </div>
      </div>

      <label className="field">
        <span>Problem type</span>
        <select name="type" aria-label="Problem type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="shortage">No water (shortage)</option>
          <option value="leakage">Leaking line</option>
          <option value="flooding">Flooded street</option>
        </select>
      </label>

      <section className="concern-chat" aria-live="polite" aria-label="Water concern guidance">
        <div className="chat-user-message">
          <span>You selected</span>
          <p>{CONCERN_GUIDANCE[type].label}</p>
        </div>
        <div className="chat-assistant-message">
          <div className="chat-avatar" aria-hidden="true">W</div>
          <div className="chat-bubble">
            <strong>Water Watch guide</strong>
            <p>{CONCERN_GUIDANCE[type].reply}</p>
            <ul>
              {CONCERN_GUIDANCE[type].steps.map((step) => <li key={step}>{step}</li>)}
            </ul>
            <div className="chat-contact">
              <span>Need official support? KW&amp;SC customer service:</span>
              <a href="tel:+9221111597200">+92 21 111 597 200</a>
              <a href="https://www.kwsc.gos.pk/" target="_blank" rel="noreferrer">Official KW&amp;SC contact</a>
            </div>
          </div>
        </div>
      </section>

      <label className="field">
        <span>Area</span>
        <div className="area-autocomplete">
          <input
            name="area"
            value={area}
            placeholder="Type an area, e.g. Gulshan or Mehmoodabad"
            required
            maxLength="80"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showAreas && suggestions.length > 0}
            aria-controls="area-suggestions"
            onFocus={() => setShowAreas(true)}
            onBlur={() => setShowAreas(false)}
            onChange={(e) => {
              areaEdited.current = true;
              setArea(e.target.value);
              setAreaStatus("");
              setMsg("");
              setShowAreas(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && showAreas && suggestions.length) {
                e.preventDefault();
                areaEdited.current = true;
                setArea(suggestions[0].name);
                setShowAreas(false);
              }
            }}
          />
          {showAreas && suggestions.length > 0 && (
            <ul className="area-suggestions" id="area-suggestions" role="listbox">
              {suggestions.map(({ name }) => (
                <li key={name} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      areaEdited.current = true;
                      setArea(name);
                      setShowAreas(false);
                      setAreaStatus("");
                      setMsg("");
                    }}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </label>

      <label className="field">
        <span>What is happening?</span>
        <textarea name="description" placeholder="Describe the issue so others can confirm it..." required maxLength="500" rows="4" />
      </label>

      <label className="field">
        <span>Photo (optional)</span>
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo" className="file-input" />
      </label>

      <div className="location-row">
        <button type="button" className="ghost-btn" onClick={locate}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2v3M12 19v3M4.2 12H2M22 12h-2.2M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
          Use my location
        </button>
        <p className={`spot-status ${spot ? "ready" : ""}`}>{spot ? `Spot marked: ${spot.lat.toFixed(4)}, ${spot.lng.toFixed(4)}` : "Or click the map to mark the spot."}</p>
      </div>
      {areaStatus && <p className="area-lookup-status" role="status">{areaStatus}</p>}

      <button type="submit" className="submit-btn" disabled={busy}>{busy ? "Sending..." : "Send report"}</button>
      {msg && <p className="form-msg" role="status">{msg}</p>}
    </form>
  );
}
