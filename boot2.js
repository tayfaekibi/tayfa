// Açılış ekranı çizildikten sonra çalışan başlangıç kodu (içerik güvenlik kuralı gereği ayrı dosyada)
/* iPhone'un açılış resmi ekranın tamamına göre çizili (yazı ekran boyunun %32'sinde). Uygulamaya üstteki saat alanı
   verilmediği için sayfa d piksel aşağıdan başlıyor; yazı aynı yerde dursun diye d kadar yukarı alınır. */
(function () { try {
  var d = screen.height - window.innerHeight;
  if (navigator.standalone && d > 0 && d < 90) document.querySelector('#splash .sp-title').style.top = (screen.height * 0.32 - d) + 'px';
} catch (e) {} })();
/* Uygulama kodu, açılış ekranı çizilip "Tayfa" dolmaya başladıktan sonra yüklenir (açılış animasyonu beklemesin) */
(function () {
  window.__spT0 = performance.now();
  var files = ['app.js','config.js','vendor/supabase.js','anilar.js','sohbet.js','oyunlar.js','quiz.js','kingui.js','okeyui.js','voice.js','e2e.js','radio.js','hava.js','hatirlat.js','bilgi.js','bilgi-tt.js','bilgi-dt.js','bilgi-tc.js','bilgi-dc.js','bilgi-te.js','bilgi-de.js','bilgi-je.js','ses.js','hizli.js','ozet.js','cizim.js','supabase/functions/_shared/botai.js','supabase/functions/_shared/ek.js','supabase/functions/_shared/tavla.js','supabase/functions/_shared/king.js','supabase/functions/_shared/batak.js','supabase/functions/_shared/okey.js','supabase/functions/_shared/taunts.js'];
  var started = false;
  function start() {
    if (started) return; started = true;
    try { files.forEach(function (f) { var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = f; document.head.appendChild(l); }); } catch (e) {}
    var sc = document.createElement('script'); sc.type = 'module'; sc.src = 'app.js'; document.body.appendChild(sc);
  }
  var quick = document.documentElement.classList.contains('sp-quick');
  requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(start, quick ? 0 : 120); }); });
  setTimeout(start, 900); /* sekme arka plandaysa kareler gelmez; yine de başla */
})();
