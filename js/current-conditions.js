// The iframe owns both the CDIP request and the clock. The lead reports
// the inputs, before any limits the renderer imposes on the drawn wave.
const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

export function conditionsLead({ status, swell, tide }) {
  if (status === 'manual') return 'You’re exploring a custom scene. Reload the page to return to current conditions.';
  if (status === 'down') return 'The swell estimate is unavailable. The simulation is using a preset swell.';
  if (status !== 'ok' || !Number.isFinite(swell?.hs) || !Number.isFinite(swell?.tp)) return '';

  const time = Number.isFinite(swell.time) && swell.time > 0
    ? ' for ' + pacific.format(swell.time * 1000) : '';
  const source = swell.stale ? 'The cached CDIP estimate' : 'CDIP’s estimate';
  const wave = `${source}${time} puts the swell at ${swell.hs.toFixed(1)} m with a ${Math.round(swell.tp)}-second period.`;
  if (!Number.isFinite(tide)) return wave;
  const level = Math.abs(tide) < 0.005 ? 'at mean sea level'
    : `${Math.abs(tide).toFixed(2)} m ${tide < 0 ? 'below' : 'above'} mean sea level`;
  return `${wave} The predicted tide at Monterey is now ${level}.`;
}

export function connectConditions(frame, lead) {
  // The essay unloads distant WebGL frames. Drop their old readings before
  // the next load, and also handle a reading that arrived before this script.
  const fallback = lead.textContent;
  function update() {
    if (!frame.hasAttribute('src')) delete frame.dataset.reading;
    const text = frame.dataset.reading && conditionsLead(JSON.parse(frame.dataset.reading));
    if (lead.textContent !== (text || fallback)) lead.textContent = text || fallback;
  }
  new MutationObserver(update).observe(frame, { attributeFilter: ['data-reading', 'src'] });
  update();
}
