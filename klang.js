/* Geräusche für alle Spiele der Sammlung, samt Stummschalter in der Kopfzeile. Wird von jeder index.html geladen.
   Alles wird im Browser erzeugt, es gibt keine Tondateien. Aufruf: klang('karte'), klang('wuerfel', 3).
   Am iPhone gilt zusätzlich der Stumm-Modus des Geräts, laufende Musik spielt weiter. */
{
const KEY = 'spiele.ton';
let an = true, ctx = null, aus, rausch;   /* aus = Summe aller Töne, etwas angehoben und gegen Übersteuern begrenzt */
try { an = localStorage.getItem(KEY) !== 'aus'; } catch (e) {}
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}

/* Browser erlauben Ton erst nach einem Tipp. Nach einem Anruf oder App-Wechsel weckt der nächste Tipp ihn wieder auf. */
function wecken() {
  if (!an) return;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const c = ctx.createDynamicsCompressor(); c.connect(ctx.destination);
      aus = ctx.createGain(); aus.gain.value = 1.6; aus.connect(c);
      rausch = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = rausch.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch (e) { ctx = null; }
}
for (const t of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(t, wecken, { capture: true, passive: true });

/* Lautstärke: in a Sekunden auf v, danach in d Sekunden auf null */
function huelle(t, v, a, d) {
  const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d);
  g.connect(aus); return g;
}
/* Ton von f nach f2 Hertz */
function ton(t, f, d, v = .2, form = 'triangle', f2 = f, a = .006) {
  const o = ctx.createOscillator(); o.type = form; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  o.connect(huelle(t, v, a, d)); o.start(t); o.stop(t + a + d + .02);
}
/* Gefiltertes Rauschen: Reiben, Klappern, Wischen */
function ger(t, f, d, v = .3, q = 1, f2 = f, a = .004) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = rausch; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  s.connect(b); b.connect(huelle(t, v, a, d)); s.start(t, Math.random() * .5); s.stop(t + a + d + .02);
}
const zufall = (a, b) => a + Math.random() * (b - a);
const folge = (t, L, schritt, v, form) => L.forEach((f, i) => ton(t + i * schritt, f, i === L.length - 1 ? .7 : .2, v, form));

const KLANG = {
  tipp(t) { ton(t, 620, .04, .07, 'sine', 480); },
  /* Karten klatschen auf den Tisch */
  karte(t, n = 1) { for (let i = 0; i < Math.min(n, 4); i++) { const s = t + i * .075; ger(s, 2600, .05, .45, .8, 1300); ton(s + .008, 170, .07, .3, 'sine', 90); } },
  mischen(t) { for (let i = 0; i < 16; i++) ger(t + i * .032 + zufall(0, .008), zufall(2400, 3800), .025, .2 + i * .008, 1.5); ger(t + .6, 1600, .09, .4, .8, 900); ton(t + .6, 150, .09, .25, 'sine', 80); },
  /* Passen: zweimal mit dem Knöchel auf den Tisch */
  passt(t) { for (const s of [t, t + .12]) { ton(s, 210, .07, .35, 'sine', 120); ger(s, 700, .025, .25, 2); } },
  stich(t) { ger(t, 700, .28, .3, .9, 2600, .08); },
  dran(t) { ton(t, 659, .16, .13, 'sine'); ton(t + .11, 880, .32, .13, 'sine'); },
  wuerfel(t, n = 5) { for (let i = 0; i < n * 3; i++) { const s = t + .02 + .6 * (i / (n * 3)) ** 1.3 + zufall(0, .03); ger(s, zufall(1500, 3200), .022, zufall(.25, .5), 3); ton(s, zufall(320, 520), .025, .12, 'triangle', 240); } },
  /* Kreide auf der Tafel, ein Strich nach dem anderen */
  kreide(t, n = 1) { for (let i = 0; i < n; i++) ger(t + i * .17, 3400, .1, .3, 2.5, 2300, .02); },
  streichen(t) { ger(t, 3000, .2, .3, 2, 1300, .02); ton(t + .1, 220, .2, .12, 'triangle', 150); },
  wischen(t) { ger(t, 1100, .14, .22, .8, 1700, .05); ger(t + .2, 1700, .14, .22, .8, 1000, .05); },
  /* Ein Sack plumpst hin */
  sack(t) { ton(t, 300, .16, .12, 'sine', 120); ton(t + .15, 190, .22, .5, 'sine', 75); ger(t + .15, 380, .13, .5, .8, 180); },
  gut(t) { folge(t, [523, 659, 784], .1, .15); },
  schlecht(t) { ton(t, 233, .24, .17, 'triangle', 220); ton(t + .26, 196, .5, .19, 'triangle', 139); },
  kniffel(t) { folge(t, [523, 659, 784, 1047, 784, 1047], .1, .17); for (const f of [523, 659, 784]) ton(t + .5, f, .7, .09); },
  sieg(t) { folge(t, [392, 523, 659, 784], .13, .17); for (const f of [523, 659, 1047]) ton(t + .52, f, .9, .1); },
  verloren(t) { [294, 277, 262, 247].forEach((f, i) => ton(t + i * .2, f, i === 3 ? .8 : .17, .17, 'triangle', i === 3 ? 185 : f)); }
};
window.klang = (name, n) => {
  if (!an || !ctx || document.hidden) return;
  const los = () => KLANG[name](ctx.currentTime + .01, n);
  /* Der erste Tipp weckt den Ton noch auf. Was zu spät käme, bleibt still. */
  if (ctx.state === 'running') los(); else { const t = Date.now(); ctx.resume().then(() => { if (an && Date.now() - t < 400) los(); }, () => {}); }
};

const css = document.createElement('style');
css.textContent = `#ton{flex:none;width:44px;height:44px;min-height:44px;padding:0;display:grid;place-items:center;background:none;color:inherit}
#ton svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#ton .v{fill:currentColor}#ton[aria-pressed=true] svg{opacity:.7}
@media (max-width:479px){header:has(#ton){gap:6px}}`;
document.head.append(css);
const b = document.createElement('button');
b.id = 'ton'; b.type = 'button'; b.setAttribute('aria-label', 'Stumm');
function zeigen() {
  b.setAttribute('aria-pressed', !an); b.title = an ? 'Ton ausschalten' : 'Ton einschalten';
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="v" d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/>' + (an ? '<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.200a8.200 8.200 0 0 1 0 11.600"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>') + '</svg>';
}
b.addEventListener('click', () => {
  an = !an; try { localStorage.setItem(KEY, an ? 'an' : 'aus'); } catch (e) {}
  zeigen();
  if (an) { wecken(); klang('dran'); } else if (ctx) ctx.suspend().catch(() => {});
});
addEventListener('storage', e => { if (e.key === KEY) { an = e.newValue !== 'aus'; zeigen(); if (!an && ctx) ctx.suspend().catch(() => {}); } });
zeigen(); document.querySelector('header h1').after(b);
}
