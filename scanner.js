/* QR-Code eines Tisches mit der Kamera lesen, für alle Spiele. scanTisch(join) ruft join(code) auf, wenn der Code zu
   diesem Spiel gehört. Einladungen zum anderen Spiel öffnen dieses. Das Bild verlässt das Handy nicht. */
{
const root = new URL('.', document.currentScript.src), hier = document.documentElement.dataset.spiel;
const css = document.createElement('style');
css.textContent = `
#scan{border:0;margin:auto;padding:16px;width:min(400px,calc(100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));max-height:calc(100dvh - 32px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));border-radius:20px;background:var(--bg);color:var(--ink)}
#scan::backdrop{background:#000b}
#scan .v{position:relative;aspect-ratio:1;max-height:60dvh;margin:auto;border-radius:14px;overflow:hidden;background:#000}
#scan video{width:100%;height:100%;object-fit:cover;display:block}
#scan .v::after{content:"";position:absolute;inset:16%;border:3px solid var(--gold);border-radius:16px}
#scan p{margin:12px 0;font-size:15px;text-align:center}
#scan button{width:100%;background:var(--line);color:var(--ink)}`;
document.head.append(css);

/* Liefert {spiel, code} oder null, wenn der QR-Code keine Einladung zu einem Tisch ist */
const lies = t => {
  let u; try { u = new URL(t); } catch (e) { return null; }
  const m = /^#tisch=([a-z0-9-]{5,40})$/i.exec(u.hash);
  if (!m || ![location.hostname, 'scheiss-paris.fglab.dev', 'kniffel.fglab.dev', 'zauberflo.github.io'].includes(u.hostname)) return null;
  return { spiel: u.hostname === 'kniffel.fglab.dev' ? 'kniffel' : /\/(kniffel|spielen)\//.exec(u.pathname)?.[1] || 'paris', code: m[1].toLowerCase() };
};
let lib;
const jsqr = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = root + 'jsqr.js'; s.onload = () => ok(window.jsQR); s.onerror = () => { lib = null; no(Error()); }; document.head.append(s); });

window.scanTisch = async join => {
  const d = document.createElement('dialog'); let stream, zu = false;
  d.id = 'scan'; d.setAttribute('aria-label', 'QR-Code scannen');
  d.innerHTML = '<div class="v"><video playsinline muted></video></div><p role="status">Halte die Kamera auf den QR-Code am anderen Handy.</p><button type="button">Abbrechen</button>';
  document.body.append(d); d.showModal();
  const say = t => { d.querySelector('p').textContent = t; }, video = d.querySelector('video');
  d.addEventListener('close', () => { zu = true; stream?.getTracks().forEach(t => t.stop()); d.remove(); });
  d.querySelector('button').addEventListener('click', () => d.close());
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error();
    const [qr, s] = await Promise.all([jsqr(), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).then(s => stream = s)]);
    if (zu) return s.getTracks().forEach(t => t.stop());
    video.srcObject = s; await video.play();
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    while (!zu) {
      const w = video.videoWidth, h = video.videoHeight, k = Math.min(1, 640 / Math.max(w, h));
      if (w) {
        c.width = w * k; c.height = h * k; x.drawImage(video, 0, 0, c.width, c.height);
        const r = qr(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (r?.data) {
          const e = lies(r.data);
          if (e) { d.close(); if (e.spiel === hier) join(e.code); else location.href = root + (e.spiel === 'paris' ? '' : e.spiel + '/') + '#tisch=' + e.code; return; }
          say('Das ist keine Einladung zu einem Tisch.');
        }
      }
      await new Promise(r => setTimeout(r, 120));
    }
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop()); if (zu) return;
    d.querySelector('.v').hidden = true;
    say(e.name === 'NotAllowedError' ? 'Die App darf die Kamera nicht benutzen. Erlaub es in den iPhone-Einstellungen oder gib den Tischcode ein.' : 'Die Kamera geht hier nicht. Gib stattdessen den Tischcode ein.');
  }
};
}
