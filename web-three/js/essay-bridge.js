// A deliberately small, same-origin interface for the essay's linked views.
// The renderer still owns tide, terrain and wave calculations. The parent owns
// only the experiment clock, so differently timed iframe loads cannot drift.
export const ESSAY_CHANNEL = 'pointbreak-essay-v1';

export function installEssayBridge({ host = window, setTime, setTide, snapshot }) {
  const parent = host.parent;
  if (parent === host || host.location.origin === 'null') return () => {};
  const origin = host.location.origin;
  const reply = () => parent.postMessage({
    channel: ESSAY_CHANNEL, type: 'ready', state: snapshot(),
  }, origin);
  const receive = (event) => {
    if (event.source !== parent || event.origin !== origin) return;
    const data = event.data;
    if (!data || data.channel !== ESSAY_CHANNEL) return;
    if (data.type === 'clock') {
      if (typeof data.time === 'number' && Number.isFinite(data.time) && data.time >= 0)
        setTime(data.time);
    } else if (data.type === 'configure') {
      if (typeof data.tide === 'number' && Number.isFinite(data.tide)) setTide(data.tide);
      if (typeof data.time === 'number' && Number.isFinite(data.time) && data.time >= 0)
        setTime(data.time);
      reply();
    } else if (data.type === 'hello') reply();
  };
  host.addEventListener('message', receive);
  reply();
  return () => host.removeEventListener('message', receive);
}
