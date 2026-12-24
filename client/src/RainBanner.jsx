import { useEffect, useState } from "react";

export default function RainBanner() {
  const [text, setText] = useState("Checking Karachi's rain forecast...");
  const [tone, setTone] = useState("loading");

  useEffect(() => {
    fetch("https://api.open-meteo.com/v1/forecast?latitude=24.86&longitude=67.01&daily=precipitation_sum&timezone=Asia%2FKarachi&forecast_days=3")
      .then((r) => r.json())
      .then(({ daily }) => {
        const mm = daily.precipitation_sum.reduce((a, b) => a + b, 0);
        if (mm >= 20) {
          setTone("alert");
          setText(`Heavy rain likely: ${mm.toFixed(0)} mm expected in the next 3 days. Avoid low-lying roads.`);
        } else if (mm > 0.5) {
          setTone("mild");
          setText(`Some rain expected: ${mm.toFixed(1)} mm in the next 3 days.`);
        } else {
          setTone("clear");
          setText("No significant rain forecast for the next 3 days.");
        }
      })
      .catch(() => { setTone("mild"); setText("Rain forecast is unavailable right now."); });
  }, []);

  return (
    <div className={`rain-banner tone-${tone}`} role="status" aria-live="polite">
      <span className="rain-icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M7 18l-1 2M12 18l-1 2M17 18l-1 2M7 14h9a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.7 1.7A3.5 3.5 0 0 0 6 14h1Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </span>
      <p>{text}</p>
    </div>
  );
}
