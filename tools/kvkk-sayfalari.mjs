// aydinlatma.html ve acik-riza.html sayfalarını kvkk.js'teki metinlerden üretir (sayfalarda betik çalışmaz).
// Kullanım: node tools/kvkk-sayfalari.mjs
import { writeFileSync } from 'fs';
import { aydinlatmaHtml, rizaHtml } from '../kvkk.js';
const page = (title, body) => `<!doctype html>
<html lang="tr">
<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'none'; object-src 'none'; base-uri 'self'">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Tayfa · ${title}</title>
<link rel="stylesheet" href="style.css">
<style>
  .doc { max-width: 640px; margin: 0 auto; padding: calc(env(safe-area-inset-top, 0px) + 24px) 20px 48px; line-height: 1.6; font-size: 15px; }
  .doc h1 { font-size: 24px; margin-bottom: 4px; }
  .doc h2 { font-size: 17px; margin: 22px 0 6px; }
  .doc ul, .doc ol { padding-left: 20px; margin: 6px 0; }
  .doc li { margin: 3px 0; }
  .doc p { margin: 6px 0; }
  .doc .kv-ver { font-size: 13px; opacity: .7; }
  .doc .kv-note { font-size: 13.5px; opacity: .8; }
  .doc .kv-free { font-weight: 800; font-size: 16px; padding: 10px 12px; border-radius: 12px; background: rgba(46,160,110,.12); }
  .doc .other { display: inline-block; margin-top: 18px; }
</style>
</head>
<body>
<article class="doc">
  <a class="back" href="./">‹ Uygulamaya dön</a>
${body}
</article>
</body>
</html>
`;
writeFileSync(new URL('../aydinlatma.html', import.meta.url), page('Aydınlatma Metni', aydinlatmaHtml() + '\n<a class="other" href="acik-riza.html">Açık Rıza Metni ›</a>'));
writeFileSync(new URL('../acik-riza.html', import.meta.url), page('Açık Rıza Metni', rizaHtml() + '\n<a class="other" href="aydinlatma.html">Aydınlatma Metni ›</a>'));
console.log('yazıldı');
