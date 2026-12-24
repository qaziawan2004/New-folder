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

const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function ReportForm({ spot, setSpot, onSaved }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState("");
  const [showAreas, setShowAreas] = useState(false);
  const [areaStatus, setAreaStatus] = useState("");
  const areaEdited = useRef(false);
  const lastLookupAt = useRef(0);

  const suggestions = area.trim()
    ? AREAS.filter(({ name, aliases }) => [name, ...aliases]
      .some((candidate) => normalize(candidate).includes(normalize(area))))
      .slice(0, 6)
    : [];

  useEffect(() => {
    if (!spot) return undefined;

    const controller = new AbortController();
    let timer;
    areaEdited.current = false;

    const lookup = async () => {
      const delay = Math.max(0, 1000 - (Date.now() - lastLookupAt.current));
      await new Promise((resolve) => { timer = setTimeout(resolve, delay); });
      if (controller.signal.aborted) return;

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
        setAreaStatus("Area lookup failed. Choose a suggestion or enter it manually.");
        setMsg(error.message);
      }
    };

    lookup();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [spot]);

  const locate = () => navigator.geolocation.getCurrentPosition(
    (p) => setSpot({ lat: p.coords.latitude, lng: p.coords.longitude }),
    () => setMsg("Couldn't get your location. Click the map instead."));

  async function send(e) {
    e.preventDefault();
    if (!spot) return setMsg("Click the map to mark the spot first.");
    const form = e.target;
    const body = new FormData(form);
    body.append("lat", spot.lat);
    body.append("lng", spot.lng);
    setBusy(true);
    try {
      await api("/reports", { method: "POST", body });
      form.reset();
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
        <select name="type" aria-label="Problem type" defaultValue="shortage">
          <option value="shortage">No water (shortage)</option>
          <option value="leakage">Leaking line</option>
          <option value="flooding">Flooded street</option>
        </select>
      </label>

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
