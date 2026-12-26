import index from './index.html';
import css from './style.css';
import app from './app.txt';
import engine from './engine.txt';
import sw from './sw.txt';
import manifest from './manifest.txt';
import svg from './icon.svg';
import png from './icon.b64';
const t = (text, type) => ({ text, type: type + ';charset=utf-8' });
export const files = { 'index.html': t(index, 'text/html'), 'style.css': t(css, 'text/css'), 'app.js': t(app, 'text/javascript'), 'engine.js': t(engine, 'text/javascript'), 'sw.js': t(sw, 'text/javascript'),
  'manifest.webmanifest': t(manifest, 'application/manifest+json'), 'icon.svg': t(svg, 'image/svg+xml'), 'icon.png': { b64: png, type: 'image/png' } };
