/* Spielauswahl für die Sammlung: Tipp auf den Titel öffnet sie. Wird von index.html und kniffel/index.html geladen.
   Ein weiteres Spiel braucht einen eigenen Ordner, einen Eintrag hier, data-spiel am <html> und seine Dateien in sw.js. */
{
const SPIELE = [
  { id: 'paris', url: '', icon: 'strichliste.svg', name: 'Scheiss <span>Paris!</span>', text: 'Strichliste fürs Kartenspiel' },
  { id: 'spielen', url: 'spielen/', icon: 'spielen/icon.svg', name: 'Scheiss Paris <span>spielen!</span>', text: 'Gegen Computer oder mit Freunden' },
  { id: 'kniffel', url: 'kniffel/', icon: 'kniffel/icon.svg', name: 'Scheiss <span>Kniffel!</span>', text: 'Würfelspiel, auch online' }
];
const root = new URL('.', document.currentScript.src).href, hier = document.documentElement.dataset.spiel;
const get = () => { try { return localStorage.getItem('spiele.letztes'); } catch (e) { return hier; } };
const set = v => { try { localStorage.setItem('spiele.letztes', v); } catch (e) {} };

const css = document.createElement('style');
/* Gilt für alle Fenster der Sammlung: Sie sitzen mittig im freien Bereich, nicht über der seitlichen Statusleiste des iPhone Duo */
css.textContent = `
dialog[id]{inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
header h1 #spiele{display:inline-flex;align-items:center;gap:10px;max-width:100%;min-height:44px;margin:-6px 0 -6px -6px;padding:0 6px;background:none;color:inherit;font:inherit;letter-spacing:inherit;line-height:1.05;text-align:left}
#spiele svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;opacity:.75}
#spiele img{flex:none}
@media (max-width:479px){#spiele .t{width:min-content}}
#auswahl{border:0;margin:auto;padding:18px;width:min(400px,calc(100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));max-height:calc(100dvh - 32px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow-y:auto;border-radius:20px;background:var(--bg);color:var(--ink)}
#auswahl:focus{outline:0}
#auswahl::backdrop{background:#000b}
#auswahl h2{margin:0 0 12px}
#auswahl a{display:flex;align-items:center;gap:14px;padding:12px;margin-top:10px;border-radius:16px;background:var(--felt);color:#f6f0df;text-decoration:none;border:3px solid transparent}
#auswahl a[aria-current]{border-color:var(--gold)}
#auswahl a img{width:56px;height:56px;border-radius:13px;flex:none}
#auswahl a b{display:block;font:400 21px/1.15 "Alfa Slab One",Georgia,serif}#auswahl a b span{color:var(--gold)}
#auswahl a small{display:block;font-size:14px;line-height:1.35;margin-top:3px}
#auswahl button{width:100%;margin-top:14px;background:var(--line);color:var(--ink)}`;
document.head.append(css);

const d = document.createElement('dialog');
d.id = 'auswahl'; d.tabIndex = -1; d.autofocus = true; d.setAttribute('aria-labelledby', 'auswahl-t');
d.innerHTML = '<h2 id="auswahl-t">Was spielt ihr?</h2>' + SPIELE.map(s =>
  '<a href="' + root + s.url + '" data-id="' + s.id + '"' + (s.id === hier ? ' aria-current="page"' : '') + '><img src="' + root + s.icon + '" alt=""><span><b>' + s.name + '</b><small>' + s.text + '</small></span></a>').join('') +
  '<button type="button">Schließen</button>';
document.body.append(d);
d.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (a) { e.preventDefault(); if (a.dataset.id === hier) return d.close(); set(a.dataset.id); location.href = a.href; }
  else if (e.target === d || e.target.closest('button')) d.close();
});
document.getElementById('spiele').addEventListener('click', () => d.showModal());
/* Beim allerersten Start (ohne Einladungslink) gleich fragen, danach öffnet sich das zuletzt gespielte Spiel */
if (!get() && !window.EINLADUNG) d.showModal();
set(hier);
}
