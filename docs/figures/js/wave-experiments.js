import { ESSAY_CHANNEL } from '../sim/web-three/js/essay-bridge.js';

// One clock per experiment; iframe load time never becomes simulation time.
// A group is loaded/unloaded together so a narrow screen preserves the same
// comparison while the reader scrolls from one bed to the next.
for (const root of document.querySelectorAll('[data-wave-experiment]')) {
  const frames = [...root.querySelectorAll('[data-experiment-frame]')];
  const readings = new Map();
  const play = root.querySelector('[data-play]');
  const reset = root.querySelector('[data-reset]');
  const timeInput = root.querySelector('[data-time]');
  const timeValue = root.querySelector('[data-time-value]');
  const tideInput = root.querySelector('[data-tide]');
  const tideValue = root.querySelector('[data-tide-value]');
  const status = root.querySelector('[data-status]');
  const conditions = root.querySelector('[data-conditions]');
  const displacement = root.querySelector('[data-displacement]');
  const depth = root.querySelector('[data-depth]');
  const datum = root.querySelector('[data-datum]');
  const initialTime = Number(timeInput.value);
  let time = initialTime, tide = 0, playing = false, active = false;
  let animation = 0, last = 0, unloadTimer = 0, loadingTimer = 0;

  const send = (frame, message) => frame.contentWindow?.postMessage({
    channel: ESSAY_CHANNEL, ...message,
  }, location.origin);
  const signed = (v, digits = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`;
  const ready = () => readings.size === frames.length;

  function updateLinks() {
    frames.forEach((frame) => {
      const link = frame.closest('figure').querySelector('[data-open-model]');
      const url = new URL(frame.dataset.src, location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      hash.delete('essay');
      hash.set('controls', '1');
      hash.set('tide', String(tide));
      hash.set('sim', time.toFixed(1));
      hash.set('speed', '0');
      url.hash = hash.toString();
      link.href = url.href;
    });
  }

  function paintClock() {
    timeInput.value = String(time);
    timeValue.value = `${time.toFixed(1)} s`;
    play.textContent = playing ? 'Pause waves' : 'Play waves';
    play.setAttribute('aria-pressed', String(playing));
  }

  function broadcast(type = 'clock') {
    frames.forEach((frame) => {
      if (readings.has(frame)) send(frame, { type, time, ...(type === 'configure' ? { tide } : {}) });
    });
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(animation);
    animation = 0;
    paintClock();
    updateLinks();
  }

  function tick(now) {
    if (!playing || !active || document.hidden) { stop(); return; }
    time += Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    if (time >= Number(timeInput.max)) { time = Number(timeInput.max); stop(); }
    paintClock();
    broadcast();
    if (playing) animation = requestAnimationFrame(tick);
  }

  function showReadings() {
    play.disabled = !ready();
    if (!ready()) return;
    clearTimeout(loadingTimer);
    const values = [...readings.values()];
    const first = values[0];
    if (values.some((v) => v.H0 !== first.H0 || v.T !== first.T || v.tide !== first.tide)) {
      status.textContent = 'Matching conditions…';
      play.disabled = true;
      return;
    }
    status.textContent = frames.length > 1 ? 'Three beds · one clock · fixed camera' : 'Fixed swell · change only the tide';
    conditions.textContent = `Second Peak · H₀ ${first.H0.toFixed(2)} m · period ${first.T.toFixed(1)} s · tide ${signed(first.tide)} m relative to MSL`;
    if (!tideInput) return;
    tideInput.min = String(first.tideRange[0]);
    tideInput.max = String(first.tideRange[1]);
    tideInput.disabled = false;
    root.querySelectorAll('[data-tide-level]').forEach((button) => { button.disabled = false; });
    tideValue.value = `${signed(first.tide)} m relative to MSL`;
    datum.textContent = `MSL ≈ NAVD88 + ${first.mslAboveNavd88.toFixed(3)} m; datum transferred from Monterey. Chart transect: x = 0 m; crossings sampled every 2 m.`;
    const current = first.crossing, baseline = first.baseline;
    if (current && baseline) {
      const delta = current.z - baseline.z;
      displacement.textContent = Math.abs(delta) < 1
        ? 'At its mean-sea-level position'
        : `${Math.abs(delta).toFixed(0)} m ${delta > 0 ? 'shoreward' : 'seaward'} of its mean-sea-level position`;
      depth.textContent = `${current.depth.toFixed(1)} m water depth at the crossing`;
    } else {
      displacement.textContent = 'No threshold crossing on this transect';
      depth.textContent = 'Depth unavailable';
    }
  }

  function receive(event) {
    if (event.origin !== location.origin || event.data?.channel !== ESSAY_CHANNEL || event.data.type !== 'ready') return;
    const frame = frames.find((f) => f.contentWindow === event.source);
    if (!frame || !active || !frame.hasAttribute('src')) return;
    const firstReply = !readings.has(frame);
    readings.set(frame, event.data.state);
    if (firstReply) send(frame, { type: 'configure', time, tide });
    showReadings();
  }
  window.addEventListener('message', receive);

  play.addEventListener('click', () => {
    if (playing) { stop(); return; }
    if (!ready() || !active) return;
    if (time >= Number(timeInput.max)) time = initialTime;
    playing = true;
    last = performance.now();
    paintClock();
    animation = requestAnimationFrame(tick);
  });
  timeInput.addEventListener('input', () => {
    const requested = Number(timeInput.value);
    stop();
    time = requested;
    paintClock();
    broadcast();
    updateLinks();
  });
  reset.addEventListener('click', () => {
    stop();
    time = initialTime;
    tide = 0;
    if (tideInput) tideInput.value = '0';
    paintClock();
    broadcast('configure');
    updateLinks();
  });
  function changeTide(value) {
    if (!tideInput || !Number.isFinite(value)) return;
    tide = Math.min(Math.max(value, Number(tideInput.min)), Number(tideInput.max));
    tideInput.value = String(tide);
    broadcast('configure');
    updateLinks();
  }
  tideInput?.addEventListener('input', () => changeTide(Number(tideInput.value)));
  root.querySelectorAll('[data-tide-level]').forEach((button) => {
    button.addEventListener('click', () => changeTide(button.dataset.tideLevel === 'low'
      ? Number(tideInput.min) : button.dataset.tideLevel === 'high' ? Number(tideInput.max) : 0));
  });
  frames.forEach((frame) => frame.addEventListener('load', () => {
    if (active && frame.hasAttribute('src')) send(frame, { type: 'hello' });
  }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  const observer = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    clearTimeout(unloadTimer);
    if (active) {
      frames.forEach((frame) => {
        frame.style.visibility = '';
        frame.loading = 'eager';
        if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
      });
      if (!ready()) {
        status.textContent = 'Loading the wave experiment…';
        clearTimeout(loadingTimer);
        loadingTimer = setTimeout(() => {
          if (!ready()) status.textContent = 'The model is still loading. You can also open each view full-size below.';
        }, 15000);
      }
    } else {
      stop();
      unloadTimer = setTimeout(() => {
        readings.clear();
        play.disabled = true;
        frames.forEach((frame) => { frame.style.visibility = 'hidden'; frame.removeAttribute('src'); });
      }, 4000);
    }
  }, { rootMargin: '15% 0px' });
  observer.observe(root);
  window.addEventListener('pagehide', () => {
    stop();
    observer.disconnect();
    clearTimeout(unloadTimer);
    clearTimeout(loadingTimer);
    window.removeEventListener('message', receive);
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    window.addEventListener('message', receive);
    observer.observe(root);
  });
  paintClock();
  updateLinks();
}
