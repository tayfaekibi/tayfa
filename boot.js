// Sayfa çizilmeden önce çalışan küçük başlangıç kodu (içerik güvenlik kuralı gereği ayrı dosyada)
try { if (location.hash.length > 1 || location.search.indexOf('g=') > -1 || sessionStorage.getItem('tayfa-yenilendi')) document.documentElement.classList.add('sp-quick'); } catch (e) {}
// Stil dosyaları açılışı bekletmeden yüklenir; yüklenince devreye alınır
(function () {
  var ls = document.querySelectorAll('link[data-async]');
  for (var i = 0; i < ls.length; i++) (function (l) {
    var on = function () { l.media = 'all'; };
    if (l.sheet) on(); else { l.addEventListener('load', on); setTimeout(function () { if (l.sheet) on(); }, 0); }
  })(ls[i]);
})();
