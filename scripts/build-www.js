// Copies only the web app files into www/ for Capacitor.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'www');
const include = [
  'index.html', 'app.js', 'style.css', 'home.css', 'header.jpg', 'version.json', 'games.json', 'manifest.json',
  'sw.js', 'icon-192.png', 'icon-512.png', 'games'
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of include) {
  const src = path.join(root, item);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(out, item), { recursive: true });
}
console.log('www ready:', fs.readdirSync(out).join(', '));
