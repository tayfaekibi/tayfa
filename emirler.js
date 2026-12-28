// "Dediğimi Yap" komutları: ekrandan bağımsız, saf hesap. Her komut bir "iş"tir: ne yazdığı, süresi, dokununca / bırakınca / zaman
// geçtikçe ne olduğu. Komut sayısı elle yazılmaz: ölçüt (renk, kelime, sayı, yüz…) × hareket (bas, 2 kere bas, tut-bırak) × sürpriz
// birleşir. İşlerin sonucu: 'ok' ya da ['fail', neden].
let R = Math.random;
export const setRandom = (f) => { R = f; };
const rnd = (a, b) => a + R() * (b - a), int = (a, b) => Math.floor(rnd(a, b + 1)), pick = (l) => l[Math.floor(R() * l.length)];
const shuf = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const F = (n) => ['fail', n], UP = (s) => s.toLocaleUpperCase('tr-TR');
const read = (s) => .75 + String(s).length * .032; // okuma payı

// ================================================================== iş türleri
// tick(t, dt, held), down(t, x, y), up(t): x,y düğmenin ortasına göre, yarıçap = 1
const base = (kind, o) => ({ kind, say: '', sub: '', lim: 4, end: F('Süre doldu'), tick() {}, down() {}, up() {}, ...o });
function taps(o) {
  const j = base('taps', { n: 1, c: 0, at: 0, lastT: -9, ...o });
  j.lim = o.lim ?? read(j.say) + 1.1 + j.n * (j.slow ? .95 : .34);
  j.down = (t) => { if (j.slow && j.c && t - j.lastT < .5) return F('Yavaş dedim'); j.lastT = t; j.c++; if (j.c > j.n) return F(`${j.n} kere dedim, fazla bastın`); if (j.c === j.n) { if (j.n === 1 || j.fast) return 'ok'; j.at = t; } };
  j.tick = (t) => { if (j.at && t - j.at > .55) return 'ok'; };
  j.end = j.end[1] === 'Süre doldu' ? F(j.n > 1 ? 'Yetiştiremedin' : 'Basmadın') : j.end;
  if (j.n > 1) { const e = j.end; j.end = () => (j.c === j.n ? 'ok' : e); }
  return j;
}
const no = (o) => { const j = base('no', { end: 'ok', why: 'Basmayacaktın', ...o }); j.lim = o.lim ?? Math.max(1.7, read(j.say) + .7); j.down = () => F(j.why); return j; };
function stream(o) { // art arda geçen şeyler: hit olan gelince davran
  const j = base('stream', { act: 'tap', each: 1, lead: 0, c: 0, i: -1, ...o }); if (!j.lead) j.lead = j.lead0 = Math.max(.7, read(j.say) - .35);
  j.lim = j.lead + j.items.length * j.each + .12; const has = j.items.some((x) => x.hit); j.end = has ? F('Kaçırdın') : 'ok';
  j.idx = (t) => (t < j.lead ? -1 : Math.floor((t - j.lead) / j.each)); j.cur = (t) => j.items[j.idx(t)] || null;
  j.near = (t) => { const c = j.cur(t); if (c?.hit) return true; const p = j.items[j.idx(t) - 1]; return !!p?.hit && (t - j.lead) % j.each < .16; };
  j.tick = (t, dt, held) => {
    const i = j.idx(t); if (j.act === 'hold' && i >= 1 && !held && !j.rel) return F('Basılı tutacaktın');
    if (i !== j.i) j.i = i; const p = j.items[i - 1]; if (p?.hit && (t - j.lead) % j.each > .16) return F('Kaçırdın');
  };
  j.down = (t) => { if (j.act === 'hold' || j.idx(t) < 0) return; if (!j.near(t)) return F(j.wrong || 'O değildi'); if (j.act === 'tap2' && ++j.c < 2) return; return 'ok'; };
  j.up = (t) => { if (j.act !== 'hold') return; if (j.idx(t) < 1 && !j.near(t)) return; if (!j.near(t)) return F('Erken bıraktın'); return 'ok'; };
  return j;
}
function gauge(o) { // basılı tuttukça dolar, aralıkta bırak
  const j = base('gauge', { v: 0, sec: 2.4, lo: .55, hi: .75, az: 'Az oldu', cok: 'Çok oldu', ...o }); j.lim = o.lim ?? read(j.say) + 1.4 + j.sec;
  j.tick = (t, dt, held) => { if (held && j.on) { j.v += dt / j.sec; if (j.v >= 1) return F(j.cok); } }; j.down = () => { j.on = true; }; j.end = F('Yetiştiremedin');
  j.up = () => { if (!j.on) return; if (j.v < .06) { j.on = false; j.v = 0; return; } return j.v < j.lo - .015 ? F(j.az) : j.v > j.hi + .015 ? F(j.cok) : 'ok'; };
  return j;
}
function zone(o) { // gezinen işaret hedefe gelince bas
  const j = base('zone', { hits: 1, h: 0, per: 1.6, lo: .4, hi: .6, lastIn: false, ...o }); j.lim = o.lim ?? read(j.say) + .6 + j.per * (j.hits * 1.35 + 1.6); j.end = F('Yetiştiremedin');
  j.pos = o.pos || ((t) => { const q = (t / j.per) % 1; return j.loop ? q : q < .5 ? q * 2 : 2 - q * 2; });
  j.in = (t) => { const p = j.pos(t); return p >= j.lo - .02 && p <= j.hi + .02; };
  j.tick = (t) => { if (!j.in(t)) j.lastIn = false; };
  j.down = (t) => { if (t < .35) return; if (!j.in(t)) return F('Iskaladın'); if (j.lastIn) return; j.lastIn = true; if (++j.h >= j.hits) return 'ok'; };
  return j;
}
function react(o) { // beklenen an gelince bas; pre: bekleme, fakes: kandırmaca anları, go: an
  const j = base('react', { win: .85, fakes: [], ...o }); j.lim = j.at + j.win + .05; j.end = F(j.gec || 'Geç kaldın');
  j.stage = (t) => (t >= j.at ? 'go' : j.fakes.some((f) => t >= f && t < f + .5) ? 'fake' : 'pre');
  j.down = (t) => (t < .3 ? undefined : t < j.at - .05 ? F(j.erken || 'Erken bastın') : 'ok'); return j;
}
function rhythm(o) { // . kısa, - uzun
  const j = base('rhythm', { lead: 0, got: '', t0: 0, ...o }); j.want = j.rev ? [...j.pat].reverse().join('') : j.pat;
  if (j.hear) j.lead = .8 + [...j.pat].reduce((a, c) => a + (c === '-' ? .72 : .4), 0); j.lim = j.lead + read(j.say) + 1.4 + j.pat.length * 1.05; j.end = F('Yetiştiremedin');
  j.down = (t) => { if (t < j.lead) return; j.t0 = t; }; j.up = (t) => { if (!j.t0) return; const c = t - j.t0 >= .33 ? '-' : '.'; j.t0 = 0; if (j.want[j.got.length] !== c) return F(c === '-' ? 'Orası kısaydı' : 'Orası uzundu'); j.got += c; if (j.got.length === j.want.length) return 'ok'; };
  return j;
}
function beat(o) { // tempoya uy
  const j = base('beat', { n: 5, T: .7, h: 0, done: -1, ...o }); j.t0 = Math.max(1, read(j.say) - .3) + j.T; j.lim = j.t0 + j.T * (j.n + 1); j.at = (i) => j.t0 + i * j.T; const w = Math.min(.24, j.T * .38);
  j.tick = (t) => { if (j.h < j.n && t > j.at(j.h) + w) return F('Tempoyu kaçırdın'); };
  j.down = (t) => { const e = t - j.at(j.h); if (e < -j.T * .62) return; if (Math.abs(e) > w) return F('Tempo tutmadı'); if (++j.h >= j.n) return 'ok'; };
  return j;
}
function phase(o) { // adım adım: tut / bırak
  const j = base('phase', { gr: 1.05, ...o }); let a = 0; for (const s of j.steps) { s.at = a; a += s.d; } j.lim = a; j.end = 'ok';
  j.step = (t) => { let r = j.steps[0]; for (const s of j.steps) if (t >= s.at) r = s; return r; };
  j.tick = (t, dt, held) => { const s = j.step(t); if (t > s.at + j.gr && held !== s.dn) return F(s.dn ? 'Basılı tutacaktın' : 'Bırakacaktın'); }; return j;
}
function sneak(o) { // bakmıyorken basılı tutup ilerle, dönünce bırak
  const j = base('sneak', { p: 0, need: 2.2, ...o }); j.looks = []; let t = 1.5; for (let i = 0; i < 7; i++) { const d = rnd(.9, 1.4); j.looks.push([t, t + d]); t += d + rnd(1, 1.9); } j.lim = 9.5; j.end = F('Yetişemedin');
  j.eye = (q) => (j.looks.some(([a, b]) => q >= a && q < b) ? 2 : j.looks.some(([a]) => q >= a - .5 && q < a) ? 1 : 0);
  j.tick = (q, dt, held) => { const l = j.looks.find(([a, b]) => q >= a + .14 && q < b); if (held && l) return F('Yakalandın'); if (held) { j.p += dt / j.need; if (j.p >= 1) return 'ok'; } }; return j;
}
function spot(o) { // düğmenin yeri önemli: b(t) → [{x, y, r, real}]
  const j = base('spot', o); j.lim = o.lim ?? read(j.say) + 2.6; j.end = F('Yakalayamadın');
  j.down = (t, x, y) => { if (t < .25) return; const l = j.b(t).filter((q) => Math.hypot(q.x - x, q.y - y) < q.r * 1.12).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)); if (!l.length) return j.miss ? F(j.miss) : undefined; return l[0].real ? 'ok' : F('Sahtesine bastın'); }; return j;
}
const risk = (o) => { const j = base('risk', { end: 'ok', lim: 4.2, ...o }); if (j.mode !== 'greed') j.down = () => { j.fx = j.roll(); return 'ok'; }; else { j.v = 0; j.cut = rnd(1, 3.4); j.lim = 5.4; j.down = () => { j.on = true; }; j.tick = (t, dt, held) => { if (j.on && held) { j.v += dt; if (j.v > j.cut) { j.fx = { t: 'Kestim! Hiçbir şey yok', p: 0 }; return 'ok'; } } }; j.up = () => { if (!j.on) return; const p = Math.floor(j.v / .3) * 10; j.fx = { t: `+${p} kaptın`, p }; return 'ok'; }; } return j; };

// ================================================================== malzeme
export const COLS = { yeşil: '#3FC46A', kırmızı: '#F04E3A', mavi: '#3E9BF0', sarı: '#FFCB2E', mor: '#A866E8', turuncu: '#FF8A2B', pembe: '#FF7FB5', beyaz: '#FFFFFF' };
const CK = Object.keys(COLS), SHAPES = ['kare', 'üçgen', 'daire', 'yıldız', 'kalp', 'elmas'];
const W = {
  'şehir adı': 'Samsun Trabzon Ankara İzmir Bursa Adana Konya Sivas Van Kars Mardin Antalya Edirne Sinop Tokat Amasya Malatya Rize', 'ülke adı': 'Fransa Japonya Brezilya İtalya Mısır Kanada Norveç Portekiz Meksika Yunanistan İspanya Çin Küba Peru İran', 'meyve': 'Elma Armut Kiraz Çilek Karpuz Muz Kayısı Şeftali Üzüm Nar İncir Vişne Kivi Erik', 'sebze': 'Ispanak Pırasa Patlıcan Kabak Havuç Lahana Brokoli Bamya Kereviz Enginar Karnabahar',
  'hayvan': 'Kedi Köpek Aslan Zürafa Fil Tavşan Tilki Ayı Kaplumbağa Timsah Zebra Deve Sincap Kirpi', 'yemek': 'Lahmacun Mantı Karnıyarık Döner Pilav Menemen Dolma Köfte İskender Kuymak Keşkek Musakka', 'içecek': 'Çay Kahve Ayran Limonata Şalgam Boza Salep Kola Gazoz', 'tatlı': 'Baklava Künefe Sütlaç Lokum Kazandibi Revani Tulumba Aşure Kadayıf',
  'meslek': 'Doktor Öğretmen Pilot Berber Aşçı Avukat Marangoz İtfaiyeci Terzi Hemşire Kasap Mühendis', 'spor dalı': 'Futbol Basketbol Voleybol Güreş Yüzme Tenis Boks Okçuluk Hentbol Eskrim', 'müzik aleti': 'Gitar Bağlama Kemençe Piyano Davul Zurna Keman Ney Kanun Klarnet', 'giysi': 'Gömlek Pantolon Kazak Ceket Etek Atkı Çorap Eldiven Mont Kravat', 'araç': 'Otobüs Kamyon Bisiklet Uçak Tren Gemi Motosiklet Traktör Helikopter Tramvay',
  'mutfak eşyası': 'Tencere Tava Kaşık Çatal Kevgir Rende Süzgeç Cezve Çaydanlık Oklava', 'çiçek': 'Gül Papatya Lale Karanfil Menekşe Sümbül Orkide Zambak Nergis', 'organ': 'Kalp Akciğer Böbrek Karaciğer Mide Beyin Dalak Pankreas', 'gezegen': 'Mars Jüpiter Satürn Merkür Neptün Uranüs', 'okul eşyası': 'Silgi Cetvel Pergel Defter Kalemtıraş Tebeşir', 'ağaç': 'Çam Meşe Kavak Çınar Ladin Söğüt Gürgen', 'maden': 'Altın Bakır Demir Gümüş Krom Bor Kurşun',
};
for (const k in W) W[k] = W[k].split(' ');
// İkisine birden girebilecek öbekler birbirine yanlış cevap olarak gösterilmez
const CLASH = [['yemek', 'tatlı', 'meyve', 'sebze'], ['ağaç', 'meyve', 'çiçek'], ['mutfak eşyası', 'okul eşyası'], ['organ', 'yemek'], ['yemek', 'hayvan']];
const far = (k) => Object.keys(W).filter((x) => x !== k && !CLASH.some((c) => c.includes(k) && c.includes(x)));
const SPELL = 'yalnız/yanlız yanlış/yalnış herkes/herkez şoför/şöför sürpriz/süpriz orijinal/orjinal egzoz/egzos tıraş/traş kirpik/kiprik eşofman/eşortman birkaç/bir_kaç hiçbir/hiç_bir her_şey/herşey laboratuvar/labaratuvar profesyonel/profosyonel unvan/ünvan şarj/şarz restoran/restorant satranç/santranç pantolon/pantalon mahcup/mahçup dershane/dersane kılavuz/klavuz bisküvi/püskevit aferin/aferim maalesef/malesef tabii/tabi_ki_de çünkü/çünki poğaça/pohaça stajyer/stajer'.split(' ').map((x) => x.replace(/_/g, ' ').split('/')).filter((x) => x[0] !== 'tabii');
const FACT = [['Samsun Karadeniz kıyısındadır', 1], ['Ankara başkenttir', 1], ['Van Gölü en büyük gölümüzdür', 1], ['Bir yılda 12 ay vardır', 1], ['Balina memelidir', 1], ['Güneş bir yıldızdır', 1], ['Örümceğin 8 bacağı vardır', 1], ['Ağrı Dağı en yüksek dağımızdır', 1], ['Üçgenin 3 kenarı vardır', 1], ['Bir düzine 12 eder', 1], ['Penguen uçamaz', 1], ['Kızılırmak Karadeniz\'e dökülür', 1], ['Bir saat 60 dakikadır', 1], ['Ay Dünya\'nın uydusudur', 1], ['Yarasa memelidir', 1], ['Cumhuriyet 1923\'te ilan edildi', 1], ['Mısır Afrika\'dadır', 1], ['Buz suda yüzer', 1], ['Futbolda takım 11 kişidir', 1], ['Satrançta 64 kare vardır', 1],
  ['İzmir Karadeniz\'dedir', 0], ['Bir haftada 8 gün vardır', 0], ['Güneş batıdan doğar', 0], ['Kedi havlar', 0], ['Japonya Avrupa\'dadır', 0], ['Karenin 5 kenarı vardır', 0], ['Balık ağaçta yaşar', 0], ['Su 50 derecede kaynar', 0], ['İstanbul 1071\'de fethedildi', 0], ['Tuz tatlıdır', 0], ['Yunus bir balıktır', 0], ['Bir gün 20 saattir', 0], ['Türkiye\'de 85 il vardır', 0], ['Erciyes Trabzon\'dadır', 0], ['Dünya düzdür', 0], ['Basketbol takımı 7 kişidir', 0], ['Ağustos 30 gün çeker', 0], ['Tavuk memelidir', 0], ['Paris İtalya\'dadır', 0], ['Yüzyıl 50 yıldır', 0]];
const PROV = [['Damlaya damlaya…', 'göl olur', 'sel olur', 'yol olur', 'dert olur'], ['Sakla samanı…', 'gelir zamanı', 'yer ineği', 'olur saman', 'at çöpe'], ['Ayağını yorganına göre…', 'uzat', 'kes', 'ört', 'dik'], ['Bir elin nesi var…', 'iki elin sesi var', 'beş parmağı var', 'bir kolu var', 'yüzüğü var'], ['Komşu komşunun…', 'külüne muhtaçtır', 'gürültüsüdür', 'zilini çalar', 'dostudur'], ['Üzüm üzüme baka baka…', 'kararır', 'sararır', 'sıkılır', 'şarap olur'], ['Ak akçe…', 'kara gün içindir', 'cepte durur', 'çabuk biter', 'banka içindir'], ['Dost…', 'kara günde belli olur', 'borç ister', 'akşam gelir', 'çay ısmarlar'], ['Acele işe…', 'şeytan karışır', 'müdür karışır', 'geç kalınır', 'çay konmaz'], ['Gülü seven…', 'dikenine katlanır', 'saksı alır', 'bahçe açar', 'hapşırır'], ['Taşıma suyla…', 'değirmen dönmez', 'çay olmaz', 'banyo yapılmaz', 'göl dolmaz'], ['Keskin sirke…', 'küpüne zarar', 'turşuya yarar', 'mideyi yakar', 'salataya olur'], ['İşleyen demir…', 'ışıldar', 'paslanır', 'yorulur', 'ısınır'], ['Bugünün işini…', 'yarına bırakma', 'bana bırakma', 'pazartesi yap', 'unut gitsin'], ['Mum dibine…', 'ışık vermez', 'damlar', 'yapışır', 'çöker'], ['Tatlı dil…', 'yılanı deliğinden çıkarır', 'diş çürütür', 'pastanede olur', 'şeker gibidir']];
const OPP = 'sıcak/soğuk uzun/kısa gece/gündüz büyük/küçük hızlı/yavaş zengin/fakir dolu/boş eski/yeni yukarı/aşağı açık/kapalı temiz/kirli ağır/hafif tatlı/acı genç/yaşlı ileri/geri kalın/ince erken/geç kolay/zor ıslak/kuru sağ/sol'.split(' ').map((x) => x.split('/'));
const SND = 'Miyav/kedi Hav/köpek Mö/inek Me/kuzu Üü-ürü-üü/horoz Vak/ördek Vraak/kurbağa Ga/karga Cik/serçe Kükrer/aslan Ai/eşek'.split(' ').map((x) => x.split('/')).filter((x) => x[0] !== 'Kükrer');
const CAPT = 'Fransa/Paris Almanya/Berlin İtalya/Roma İspanya/Madrid Yunanistan/Atina Japonya/Tokyo Rusya/Moskova Mısır/Kahire İngiltere/Londra Bulgaristan/Sofya Azerbaycan/Bakü İran/Tahran Portekiz/Lizbon Avusturya/Viyana Macaristan/Budapeşte Polonya/Varşova'.split(' ').map((x) => x.split('/'));
const PLATE = { 55: 'Samsun', 6: 'Ankara', 34: 'İstanbul', 35: 'İzmir', 61: 'Trabzon', 52: 'Ordu', 28: 'Giresun', 53: 'Rize', 57: 'Sinop', 5: 'Amasya', 60: 'Tokat', 19: 'Çorum', 1: 'Adana', 7: 'Antalya', 16: 'Bursa', 42: 'Konya', 27: 'Gaziantep', 58: 'Sivas' };
const EMO = { kedi: '🐱', köpek: '🐶', tavuk: '🐔', inek: '🐮', kurbağa: '🐸', maymun: '🐵', ahtapot: '🐙', penguen: '🐧', karpuz: '🍉', muz: '🍌', pizza: '🍕', çay: '🍵', dondurma: '🍦', limon: '🍋', araba: '🚗', uçak: '✈️', roket: '🚀', bisiklet: '🚲', top: '⚽', gitar: '🎸', şemsiye: '☂️', gözlük: '🕶️', saat: '⏰', anahtar: '🔑', hayalet: '👻', robot: '🤖', palyaço: '🤡', taç: '👑', balon: '🎈', hediye: '🎁', kaktüs: '🌵', mantar: '🍄' };
const EK = Object.keys(EMO), EGRP = { 'yenebilen bir şey': ['karpuz', 'muz', 'pizza', 'dondurma', 'limon'], 'canlı bir hayvan': ['kedi', 'köpek', 'tavuk', 'inek', 'kurbağa', 'maymun', 'ahtapot', 'penguen'], 'binilen bir araç': ['araba', 'uçak', 'roket', 'bisiklet'] };

// ================================================================== ölçütler: {ad, id, hit(), oth()}
const word = (w, c) => ({ w: UP(w), c }), num = (n) => ({ w: String(n) });
const CRIT = [
  () => { const c = pick(CK); return { ad: UP(c), id: 'renk-' + c, hit: () => ({ dot: COLS[c] }), oth: () => ({ dot: COLS[pick(CK.filter((x) => x !== c))] }) }; },
  () => { const s = pick(SHAPES); return { ad: UP(s), id: 'sek-' + s, hit: () => ({ s, c: COLS[pick(CK)] }), oth: () => ({ s: pick(SHAPES.filter((x) => x !== s)), c: COLS[pick(CK)] }) }; },
  () => { const s = pick(SHAPES), c = pick(CK); return { ad: `${UP(c)} ${UP(s)}`, id: `rs-${c}-${s}`, lv: 3, hit: () => ({ s, c: COLS[c] }), oth: () => (R() < .5 ? { s, c: COLS[pick(CK.filter((x) => x !== c))] } : { s: pick(SHAPES.filter((x) => x !== s)), c: COLS[c] }) }; },
  () => { const k = pick(Object.keys(W)); return { ad: `BİR ${UP(k)}`, id: 'kel-' + k, wide: 1, hit: () => word(pick(W[k])), oth: () => word(pick(W[pick(far(k))])), slow: 1.12 }; },
  () => { const k = pick(Object.keys(W)); return { ad: `${UP(k)} OLMAYAN`, id: 'kdeg-' + k, lv: 4, hit: () => word(pick(W[pick(far(k))])), oth: () => word(pick(W[k])), slow: 1.15 }; },
  () => { const k = pick(EK); return { ad: UP(k), id: 'em-' + k, hit: () => ({ e: EMO[k] }), oth: () => ({ e: EMO[pick(EK.filter((x) => x !== k))] }) }; },
  () => { const k = pick(Object.keys(EGRP)); return { ad: UP(k), id: 'eg-' + k, lv: 2, hit: () => ({ e: EMO[pick(EGRP[k])] }), oth: () => ({ e: EMO[pick(EK.filter((x) => !EGRP[k].includes(x) && !(k.startsWith('yen') && ['çay', 'mantar', 'tavuk', 'inek', 'ahtapot', 'kaktüs'].includes(x))))] }), slow: 1.05 }; },
  () => { const m = pick(['ÇİFT', 'TEK']), p = m === 'ÇİFT' ? 0 : 1; return { ad: `${m} SAYI`, id: 'sayi-' + m, hit: () => num(int(1, 48) * 2 + p), oth: () => num(int(1, 48) * 2 + 1 - p) }; },
  () => { const n = pick([20, 30, 40, 50, 60, 70, 80]), b = R() < .5; return { ad: `${n}'${{ 20: 'den', 30: 'dan', 40: 'tan', 50: 'den', 60: 'tan', 70: 'ten', 80: 'den' }[n]} ${b ? 'BÜYÜK' : 'KÜÇÜK'} SAYI`, id: `esik-${n}-${b}`, lv: 2, hit: () => num(b ? int(n + 1, 99) : int(1, n - 1)), oth: () => num(b ? int(1, n - 1) : int(n + 1, 99)) }; },
  () => { const n = pick([3, 5, 10]); return { ad: `${{ 3: "3'ün", 5: "5'in", 10: "10'un" }[n]} KATI`, id: 'kat-' + n, lv: 4, hit: () => num(int(1, Math.floor(99 / n)) * n), oth: () => { let q; do q = int(4, 99); while (q % n === 0); return num(q); }, slow: 1.15 }; },
  () => { const n = pick(Object.keys(PLATE)); return { ad: `${UP(PLATE[n])} PLAKASI`, id: 'plaka-' + n, lv: 3, hit: () => ({ w: n.padStart(2, '0') }), oth: () => ({ w: pick(Object.keys(PLATE).filter((x) => x !== n)).padStart(2, '0') }), say: String(+n) }; },
  () => { const c = pick(CK.filter((x) => x !== 'beyaz')); return { ad: `RENGİ ${UP(c)} OLAN YAZI`, id: 'stR-' + c, lv: 3, hit: () => word(pick(CK.filter((x) => x !== c)), COLS[c]), oth: () => word(R() < .5 ? c : pick(CK), COLS[pick(CK.filter((x) => x !== c))]) }; },
  () => { const c = pick(CK); return { ad: `"${UP(c)}" YAZISI`, id: 'stY-' + c, lv: 3, hit: () => word(c, COLS[pick(CK.filter((x) => x !== c))]), oth: () => word(pick(CK.filter((x) => x !== c)), COLS[c]) }; },
  () => ({ ad: 'DOĞRU YAZILMIŞ KELİME', id: 'imla-d', lv: 2, slow: 1.35, hit: () => ({ w: pick(SPELL)[0] }), oth: () => ({ w: pick(SPELL)[1] }) }),
  () => ({ ad: 'YANLIŞ YAZILMIŞ KELİME', id: 'imla-y', lv: 4, slow: 1.35, hit: () => ({ w: pick(SPELL)[1] }), oth: () => ({ w: pick(SPELL)[0] }) }),
  () => { const d = R() < .6, f = (ok) => { const a = int(2, 9), b = int(2, 9), m = R() < .45, v = m ? a * b : a + b; return { w: `${a}${m ? '×' : '+'}${b}=${ok ? v : v + pick([-2, -1, 1, 2])}` }; }; return { ad: d ? 'DOĞRU İŞLEM' : 'YANLIŞ İŞLEM', id: 'islem-' + d, lv: d ? 1 : 4, slow: 1.45, hit: () => f(d), oth: () => f(!d) }; },
  () => { const p = pick(OPP), a = R() < .5 ? p : [p[1], p[0]]; return { ad: `"${UP(a[0])}" KELİMESİNİN TERSİ`, id: 'zit-' + a[0], lv: 1, hit: () => word(a[1]), oth: () => word(pick(pick(OPP.filter((x) => x !== p)))) }; },
  () => { const p = pick(SND); return { ad: `"${p[0]}" DİYEN`, id: 'ses-' + p[1], lv: 1, hit: () => word(p[1]), oth: () => word(pick(SND.filter((x) => x !== p))[1]) }; },
  () => { const p = pick(CAPT); return { ad: `${UP(p[0])} BAŞKENTİ`, id: 'bas-' + p[0], lv: 2, slow: 1.1, hit: () => word(p[1]), oth: () => word(pick(CAPT.filter((x) => x !== p))[1]) }; },
  () => { const p = pick(CAPT); return { ad: `BAŞKENTİ ${UP(p[1])} OLAN ÜLKE`, id: 'ulk-' + p[0], lv: 4, slow: 1.15, hit: () => word(p[0]), oth: () => word(pick(CAPT.filter((x) => x !== p))[0]) }; },
  () => { const h = pick([...'ABDEKMSTY']); const all = Object.values(W).flat(); return { ad: `"${h}" İLE BAŞLAYAN`, id: 'harf-' + h, lv: 3, slow: 1.1, hit: () => word(pick(all.filter((x) => x[0] === h))), oth: () => word(pick(all.filter((x) => x[0] !== h))) }; },
  (x) => { if (x.people.length < 2) return null; const u = pick(x.people); return { ad: UP(u.ad), id: 'yuz-' + u.id, fam: 'yuz', hit: () => ({ f: u.id }), oth: () => ({ f: pick(x.people.filter((q) => q.id !== u.id)).id }) }; },
  (x) => { if (x.people.length < 2) return null; const u = pick(x.people); return { ad: `${UP(u.ad)} OLMAYAN BİRİ`, id: 'yuzd-' + u.id, fam: 'yuz', lv: 3, hit: () => ({ f: pick(x.people.filter((q) => q.id !== u.id)).id }), oth: () => ({ f: u.id }) }; },
  (x) => { if (x.people.length < 2) return null; const f = (same) => { const a = pick(x.people), b = same ? a : pick(x.people.filter((q) => q !== a)); return { mix: [a.id, b.id] }; }; return { ad: 'İKİ YARISI AYNI KİŞİ', id: 'karma', fam: 'yuz', lv: 3, slow: 1.2, hit: () => f(true), oth: () => f(false) }; },
];
const key = (o) => JSON.stringify(o);
function critStream(x, act, forced) {
  let c = null, g = 0; while ((!c || (c.lv || 0) > x.round) && g++ < 60) c = (forced || pick(CRIT))(x); if (!c) return null;
  const n = R() < .2 ? 1 : int(2, 4), items = []; let last = '';
  for (let i = 0; i < n; i++) { let it, q = 0; do it = c.oth(); while (key(it) === last && q++ < 12); last = key(it); items.push(it); }
  items.push({ ...c.hit(), hit: true });
  const say = act === 'hold' ? `BASILI TUT\n${c.ad}\ngelince BIRAK` : `${c.ad}\ngelince ${act === 'tap2' ? '2 KERE BAS' : 'BAS'}`;
  return stream({ id: `${c.id}|${act}`, fam: c.fam || c.id.split('-')[0], say, act, items, each: (1 - .26 * x.k) * (c.slow || 1) * (act === 'tap2' ? 1.18 : 1) });
}

// ================================================================== düğmenin lafları
const EVET = `Bas!|Hadi bas artık|Bas be kardeşim|Basmazsan küserim|Bekliyorum, bas|Korkma, bas|Bas da görelim|Sen bas, gerisi bende|Bas, bir şey olmaz|Şimdi değilse ne zaman? Bas!|Bas dedim ya|Bir kere bas, söz bitiyor|Parmağın süs mü? Bas!|Annen de basardı, bas|Uyuyor musun? Bas!|Bas, çay koyuyorum|Ne bakıyorsun, bas|Basmadan geçemezsin|Basma… şaka şaka, BAS!|Ne olur bas, yalvarıyorum|Bas, aramızda kalsın|Bas, kimse bakmıyor|Basarsan adam olursun|Bas ki dünya dönsün|Usta, bir bas|Burası kaşınıyor, bas|Ya bas ya bas|Basmamak yasak|Sakın basmamazlık etme|Kahve de falcı da "bas" diyor|Naz yapma, bas|Bas, içim rahatlasın|Muhtar bas dedi|Komşu duydu bile, bas|Asansör geldi, bas|Zile bas, evdeler|Korna çal, yol açılsın|Işığı yak|Fotoğraf çekiyorum, bas|Mühürü bas, evrak bitsin|Takla atıyorum, bas da durayım|Alarm çalıyor, sustur|Beşlik çak!|Sırtıma vur, hıçkırık tuttu|Sinek kondu, vur!|Topa vur|Hapı yut, bas|Pes etme, bas|Son otobüs, bas|Kapıyı çal`.split('|');
const HAYIR = `Basma!|Sakın basma|Dokunma bana|Elini çek|Basarsan bozuşuruz|Bas desem de basma|Basmayı aklından bile geçirme|Boya ıslak, elleme|Yeni sildim, basma|Çok sıcak, dokunma|Uyuyorum, rahatsız etme|Bugün izinliyim|Şarjım bitti, elleme|Gıdıklanıyorum, basma|Kırılırım, dokunma|Elin terli, basma|Arkada kamera var, basma|Müdür geliyor, kıpırdama|Köpek var, girme|Süt taşmasın, elleme|Yaş çimento, basma|Kaynanam uyuyor, sessiz ol|Bas bas… ma!|Az kalsın "bas" diyecektim, basma|İçinde arı var|Elektrik var, dokunma|Mayın tarlası|Bir dur, nefes al|Benim yerime de dinlen|Fotoğraf çekiliyor, kıpırdama|Yemekten önce ellenmez|Müzedeyiz, dokunmak yasak|Kedi kucağımda, kalkamam|Sen iyi bir insansın, basma|Basan pişman oldu|Önce ellerini yıka|Kapıyı açma, misafir gelir|Son dilim benim, elleme`.split('|');
const SAHTE = [['BAĞLANTI KOPTU', 'Tekrar denemek için bas'], ['TEBRİKLER!', 'Ödülünü almak için bas'], ['OYUN BİTTİ', 'Yeniden başlamak için bas'], ['PİLİN %1', 'Devam etmek için bas'], ['YENİ REKOR!', 'Kutlamak için bas'], ['+1000 PUAN', 'Hemen al'], ['BEDAVA CAN', 'Bas ve kap'], ['GÜNCELLEME VAR', 'Şimdi yükle'], ['HATA 404', 'Kapatmak için bas'], ['SÜPER!', 'Sıradaki tur için bas'], ['1 ARAMA', 'Geri ara'], ['REKLAM', 'Geçmek için bas']];
const DUR = [['Heykel ol', '🗿', 3.4], ['Bebek uyuyor, şşş', '👶', 3.4], ['Aslan uyuyor, kıpırdama', '🦁', 3.6], ['Çok gizli bölge', '🚷', 3], ['Yoga yapıyoruz, bırak kendini', '🧘', 3.8], ['Saygı duruşu', '🎖️', 3.6], ['Fotoğraf: üç, iki, bir…', '📸', 3.2], ['Buz tuttun', '🧊', 3.4], ['Kuş kondu, kaçırma', '🐦', 3.4], ['Sınav var, sessizlik', '🤫', 3.2]];
const SAYI = ['Çek kapıyı', 'Alkışla', 'Çivi çak', 'Hapşır', 'Zıpla', 'Öp', 'Zil çal', 'Şınav çek', 'Para at', 'Yumurta kır', 'Göz kırp', 'Tekme at', 'Kürek çek', 'Tokalaş', 'Odun kır', 'Davula vur', 'Sinek kov', 'Pedal çevir'];
const G_ = [ // tutmalı işler: ad, tür, az, çok
  ['Çayı AÇIK doldur', 'cay', .28, 'Su gibi oldu', 'Fazla demli', 0], ['Çayı TAVŞAN KANI yap', 'cay', .58, 'Açık kaldı', 'Zift oldu', 0], ['Çayı ZİFT gibi yap', 'cay', .78, 'Daha koyu', 'Taştı', 0], ['Balonu şişir, patlatma', 'bal', .72, 'Pörsük kaldı', 'PAT!', 0], ['Balonu YARIM şişir', 'bal', .42, 'Az şişti', 'Çok şişti', 0],
  ['Köfteyi pişir', 'bar', .62, 'Çiğ kaldı', 'Yandı', '🍖'], ['Tostu kızart', 'bar', .6, 'Beyaz kaldı', 'Kömür oldu', '🥪'], ['Depoyu doldur, taşırma', 'bar', .82, 'Yolda kalırsın', 'Taştı', '⛽'], ['Telefonu %50 şarj et', 'bar', .47, 'Az şarj', 'Fazla şarj', '🔋'], ['Suyu ılık yap', 'bar', .45, 'Buz gibi', 'Haşladın', '🚿'], ['Yayı ger, bırak', 'bar', .74, 'Ok düştü', 'Yay koptu', '🏹'], ['Lastiği şişir', 'bar', .66, 'İnik kaldı', 'Patladı', '🚗'], ['Mısırı patlat', 'bar', .7, 'Patlamadı', 'Yandı', '🍿'], ['Bardağı ağzına kadar doldur', 'bar', .86, 'Eksik kaldı', 'Taştı', '🥛'], ['Türküyü uzat', 'bar', .7, 'Kısa kestin', 'Nefesin bitti', '🎤'], ['Sosisi közle', 'bar', .55, 'Çiğ kaldı', 'Yandı', '🌭'], ['Dondurmayı külaha doldur', 'bar', .68, 'Az koydun', 'Devrildi', '🍦'], ['Roketin yakıtını doldur', 'bar', .8, 'Kalkamadı', 'Patladı', '🚀'], ['Saçını kurut', 'bar', .5, 'Islak kaldı', 'Kabardı', '💇'], ['Limonu sık', 'bar', .6, 'Az çıktı', 'Çekirdek kaçtı', '🍋']];
const Z_ = [['Işık yeşile gelince BAS', 'orbit'], ['Işık yeşile gelince BAS', 'orbit'], ['İşaret yeşildeyken BAS', 'bar', '📍'], ['Top yere değince BAS', 'ball', '🏀'], ['Bardak rafa gelince BAS', 'bar', '🥛'], ['Döneri tam ortadan KES', 'bar', '🔪'], ['Golf: tam deliğe', 'bar', '⛳'], ['Karpuzu ortadan yar', 'bar', '🍉'], ['Uçağı piste indir', 'bar', '✈️'], ['Vinç: hediyeyi kap', 'bar', '🎁'], ['Çapayı at', 'bar', '⚓'], ['Kurbağa zıplasın', 'ball', '🐸'], ['Yumurta yere inince yakala', 'ball', '🥚']];
const RE = [ // {ad, pre, fake, go}: [emoji, yazı]
  { ad: 'Balık vurunca ÇEK', pre: ['🎣', 'Bekle…'], fake: ['🌊', 'Dalga geçti'], go: ['🐟', 'VURDU!'] }, { ad: 'Şimşek çakınca BAS', pre: ['☁️', '…'], fake: ['🌧️', 'Sadece yağmur'], go: ['⚡', ''], win: .75 }, { ad: 'Hapşırınca mendil ver', pre: ['🤧', 'Hap…'], fake: ['🤧', 'Haaap…'], go: ['💦', 'ŞUU!'] }, { ad: 'Yeşil yanınca BAS', pre: ['🔴', 'Bekle'], fake: ['🟡', 'Hazırlan'], go: ['🟢', 'GEÇ!'] }, { ad: 'Kaleci yatınca VUR', pre: ['🧍', 'Kaleci bakıyor'], fake: ['🕺', 'Kandırıyor'], go: ['🤸', 'YATTI!'] },
  { ad: 'Dolmuş: müsait yerde BAS', pre: ['🚐', 'Gidiyoruz'], fake: ['🚐', 'Köprüdeyiz, olmaz'], go: ['🚏', 'MÜSAİT BİR YER'] }, { ad: 'Köstebek çıkınca VUR', pre: ['🕳️', '…'], fake: ['🐇', 'Bu tavşan'], go: ['🐹', 'ÇIKTI!'] }, { ad: 'Ekmek atınca KAP', pre: ['🍞', 'Kızarıyor'], fake: ['💨', 'Sadece duman'], go: ['🥪', 'ATTI!'] }, { ad: 'Hakem düdük çalınca BAS', pre: ['🏃', 'Oyun sürüyor'], fake: ['📣', 'Seyirci bağırdı'], go: ['😗', 'DÜÜT!'] }, { ad: 'Kaynana gidince BAS', pre: ['👵', 'Bakıyor'], fake: ['👵', 'Unuttuğu bir şey varmış'], go: ['🚪', 'GİTTİ!'] },
  { ad: 'Kapı açılınca BAS', pre: ['🚪', 'Kapalı'], fake: ['🔔', 'Zil çaldı, kapalı'], go: ['🙋', 'AÇILDI!'] }, { ad: 'Güneş çıkınca BAS', pre: ['🌧️', 'Yağıyor'], fake: ['⛅', 'Az kaldı'], go: ['☀️', 'ÇIKTI!'] }, { ad: 'Paket gelince BAS', pre: ['📦', 'Dağıtıma çıktı'], fake: ['🛵', 'Komşuya geldi'], go: ['🎉', 'GELDİ!'] }, { ad: 'Kedi atlayınca BAS', pre: ['🐈', 'Bakıyor'], fake: ['🐈', 'Kuyruk salladı'], go: ['🙀', 'ATLADI!'] }, { ad: 'Çay kaynayınca BAS', pre: ['☕', 'Isınıyor'], fake: ['☕', 'Fokurduyor gibi'], go: ['♨️', 'KAYNADI!'] }, { ad: 'Halay başı işaret edince BAS', pre: ['💃', 'Dönüyoruz'], fake: ['👋', 'El salladı'], go: ['🧣', 'HOP!'] }];
const PH = [ // tut (1) / bırak (0) hikâyeleri
  { e: '✈️', s: [['Kalkış! TUT', 1], ['Türbülans! BIRAK', 0], ['Bulutlar açıldı, TUT', 1], ['Pist göründü, BIRAK', 0]] }, { e: '🤿', s: [['Dal! TUT', 1], ['Köpek balığı! BIRAK', 0], ['Gitti, TUT', 1], ['Hava bitti, BIRAK', 0]] }, { e: '🚗', s: [['Gaza bas, TUT', 1], ['Radar var! BIRAK', 0], ['Geçtik, TUT', 1], ['Kasis! BIRAK', 0]] }, { e: '💃', s: [['Halay başladı, TUT', 1], ['Müzik durdu, BIRAK', 0], ['Yeniden! TUT', 1], ['Takı töreni, BIRAK', 0]] }, { e: '🍼', s: [['Bebeği salla, TUT', 1], ['Uyudu, BIRAK', 0], ['Uyandı! TUT', 1], ['Yine uyudu, BIRAK', 0]] }, { e: '🎤', s: [['Uzun hava, TUT', 1], ['Nefes al, BIRAK', 0], ['Nakarat! TUT', 1], ['Alkış, BIRAK', 0]] }, { e: '🚿', s: [['Suyu aç, TUT', 1], ['Çok sıcak! BIRAK', 0], ['Ilıdı, TUT', 1], ['Su kesildi, BIRAK', 0]] }, { e: '🐴', s: [['Dizgini TUT', 1], ['Atla! BIRAK', 0], ['Yine TUT', 1], ['Vardık, BIRAK', 0]] }];
const SN = [['Bekçi bakmazken ilerle', '👮', '🥷', '💎'], ['Anne bakmazken dolaba git', '👩', '🧒', '🍰'], ['Öğretmen bakmazken kaç', '👨‍🏫', '🧑‍🎓', '🚪'], ['Kedi bakmazken peynire git', '🐱', '🐭', '🧀'], ['Ayı bakmazken balı kap', '🐻', '🐝', '🍯'], ['Müdür bakmazken çık', '🧑‍💼', '🏃', '🏖️']];
const BT = [['Kalbin ritmiyle bas', '❤️'], ['Davula uy', '🥁'], ['Halay adımı at', '🧣'], ['Tempo tut, alkışla', '👏'], ['Demirci gibi döv', '🔨'], ['Trenin sesine uy', '🚂'], ['Kürek çek: hey-hop', '🚣'], ['Zıpla: ip atla', '🤾']];

// ================================================================== komut aileleri: lv = açıldığı tur, w = ağırlık
const yes = (x, l, o = {}) => taps({ id: 'e:' + l, fam: 'laf', say: l, ...o }), nay = (x, l, o = {}) => no({ id: 'h:' + l, fam: 'laf', say: l, ...o });
export const FAM = [
  { k: 'evet', lv: 1, w: 4, f: (x) => yes(x, pick(EVET)) }, { k: 'hayir', lv: 1, w: 4, f: (x) => nay(x, pick(HAYIR)) },
  { k: 'say', lv: 1, w: 2.4, f: (x) => { const n = int(2, x.round > 4 ? 7 : 4), a = R() < .3 ? null : pick(SAYI); return taps({ id: `n${n}-${a || 'bas'}`, fam: 'say', n, say: a ? `${n} kere\n${UP(a)}` : `${n} KERE BAS` }); } },
  { k: 'hizli', lv: 2, w: 1, f: () => { const n = int(8, 14); return taps({ id: 'hiz' + n, fam: 'say', n, fast: true, lim: 1.6 + n * .215, say: `HIZLI HIZLI\n${n} KERE BAS` }); } },
  { k: 'yavas', lv: 2, w: 1, f: () => { const n = int(2, 4), a = pick(['Yavaş yavaş', 'Usul usul', 'Kaplumbağa gibi', 'Ağır ağır', 'Nazikçe']); return taps({ id: `yav${n}${a}`, fam: 'say', n, slow: true, say: `${UP(a)}\n${n} KERE BAS` }); } },
  { k: 'akis', lv: 1, w: 7, f: (x) => critStream(x, 'tap') }, { k: 'akis2', lv: 3, w: 2.6, f: (x) => critStream(x, 'tap2') }, { k: 'akisT', lv: 2, w: 3.2, f: (x) => critStream(x, 'hold') },
  { k: 'yuz', lv: 1, w: 3, f: (x) => critStream(x, pick(['tap', 'tap', 'hold', 'tap2']), pick(CRIT.slice(-3))) },
  { k: 'atasozu', lv: 2, w: 1.6, f: () => { const p = pick(PROV), o = shuf(p.slice(2)).slice(0, int(1, 3)); return stream({ id: 'ata' + p[0], fam: 'ata', say: `${p[0]}\ndoğru devamında BAS`, each: 1.45, items: [...o.map((w) => ({ w })), { w: p[1], hit: true }] }); } },
  { k: 'bilgi', lv: 2, w: 2, f: () => { const h = pick(FACT.filter((q) => q[1])), d = R() < .7; const l = d ? [...shuf(FACT.filter((q) => !q[1])).slice(0, int(1, 2)), h] : [...shuf(FACT.filter((q) => q[1])).slice(0, int(1, 2)), pick(FACT.filter((q) => !q[1]))]; return stream({ id: `bil${d}${l.at(-1)[0]}`, fam: 'bilgi', say: `${d ? 'DOĞRU' : 'YANLIŞ'} BİLGİ\ngelince BAS`, each: 1.9, items: l.map((q, i) => ({ w: q[0], hit: i === l.length - 1 })) }); } },
  { k: 'hafiza', lv: 3, w: 1.8, f: () => { const v = R(), mk = v < .4 ? () => { const c = pick(CK); return { dot: COLS[c] }; } : v < .75 ? () => ({ e: EMO[pick(EK)] }) : () => num(int(10, 99)); const a = mk(), n = int(2, 4), l = []; while (l.length < n) { const b = mk(); if (key(b) !== key(a)) l.push(b); } return stream({ id: 'haf' + key(a), fam: 'hafiza', say: 'Bunu aklında tut,\naynısı gelince BAS', lead: 2.1, memo: a, each: .95, items: [...l, { ...a, hit: true }] }); } },
  { k: 'cift', lv: 3, w: 1.3, f: () => { const mk = () => (R() < .5 ? { s: pick(SHAPES), c: '#FFCB2E' } : { e: EMO[pick(EK)] }); const n = int(2, 4), l = [mk()]; while (l.length < n) { const b = mk(); if (key(b) !== key(l.at(-1))) l.push(b); } return stream({ id: 'ust' + key(l.at(-1)), fam: 'hafiza', say: 'AYNISI ÜST ÜSTE\ngelince BAS', each: 1, blink: true, items: [...l, { ...l.at(-1), hit: true }] }); } },
  { k: 'say2', lv: 4, w: 1.2, f: (x) => { const k = pick(EK), n = int(2, 4), l = []; for (let i = 0; i < n; i++) l.push({ e: EMO[k] }); const o = int(1, 2); for (let i = 0; i < o; i++) l.push({ e: EMO[pick(EK.filter((q) => q !== k))] }); const it = shuf(l), lead = 1.3, ea = .72, j = taps({ id: `kac${k}${n}`, fam: 'hafiza', n, say: `Kaç ${UP(k)} geçti?\nO KADAR BAS`, lim: lead + it.length * ea + 2.2 + n * .4 }); const d = j.down; j.show = { it, lead, ea }; j.down = (t) => (t < lead + it.length * ea ? F('Bitmesini bekle') : d(t)); return j; } },
  { k: 'tut', lv: 1, w: 4, f: (x) => { const g = pick(G_), w = .2 - .07 * x.k, lo = Math.min(g[2], .96 - w); return gauge({ id: `tut-${g[0]}`, fam: 'tut', say: g[0], sub: 'Tut, yeşilde bırak', lo, hi: lo + w, az: g[3], cok: g[4], vis: g[1], e: g[5] || null, sec: rnd(1.9, 2.8) }); } },
  { k: 'sure', lv: 3, w: 1.3, f: () => { const n = pick([2, 3, 4]), a = pick(['say', 'nefesini tut', 'gözünü kapat']); return gauge({ id: `sn${n}${a}`, fam: 'tut', say: `Tam ${n} SANİYE\nBASILI TUT`, sub: `Sayaç yok, içinden ${a === 'say' ? 'say' : 'say, ' + a}`, sec: n * 1.45, lo: (n - .55) / (n * 1.45), hi: (n + .55) / (n * 1.45), vis: 'gizli', az: 'Erken bıraktın', cok: 'Fazla tuttun' }); } },
  { k: 'zaman', lv: 1, w: 3.4, f: (x) => { const z = pick(Z_), h = x.round > 2 && z[1] !== 'ball' && R() < .4 ? int(2, 3) : 1, w = (z[1] === 'orbit' ? .17 : .22) - .06 * x.k, lo = z[1] === 'ball' ? 0 : rnd(.18, .8 - w), sp = pick([1, .82, 1.2]); return zone({ id: `z-${z[0]}-${h}-${sp}`, fam: 'zaman', say: z[0], sub: h > 1 ? `${h} kere tuttur` : '', hits: h, lo, hi: z[1] === 'ball' ? .24 : lo + w, per: (z[1] === 'ball' ? 1.25 : 2.1 - .5 * x.k) * sp, loop: z[1] === 'orbit', vis: z[1], e: z[2], ...(z[1] === 'ball' ? { pos: (t) => Math.abs(Math.sin(t / (1.25 * sp) * Math.PI)) } : {}) }); } },
  { k: 'an', lv: 1, w: 3.6, f: (x) => { const r = pick(RE), nf = x.round > 1 ? int(0, 2) : 0, at = rnd(1.7, 2.6) + nf * .9, fk = []; for (let i = 0; i < nf; i++) fk.push(1.2 + i * .95); return react({ id: `an-${r.ad}-${nf}`, fam: 'an', say: r.ad, st: r, at, fakes: fk, win: r.win || .95 - .2 * x.k }); } },
  { k: 'bomba', lv: 2, w: 1.3, f: () => { const a = pick([['Bomba! SON ANDA bas', 'Patladı'], ['Fitil bitmeden AZ ÖNCE bas', 'Patladı'], ['Havai fişeği son anda at', 'Elinde patladı']]), d = rnd(2.4, 3.6); return react({ id: 'bom' + a[0], fam: 'an', say: a[0], vis: 'fuse', at: d, win: .75, gec: a[1], erken: 'Korkak, erken bastın', skin: 'bomb' }); } },
  { k: 'geri', lv: 2, w: 1.6, f: () => { const n = int(3, 5), h = R() < .45, s = pick([1, .8]); return react({ id: `geri${n}${h}${s}`, fam: 'an', say: h ? "0'ı TAHMİN ET,\ntam 0'da BAS" : "0 OLUNCA BAS", vis: h ? 'cnt0' : 'cnt', n, sp: s, at: n * s - (h ? .3 : 0), win: h ? .85 : .8 }); } },
  { k: 'telefon', lv: 2, w: 1.2, f: () => { const n = int(2, 4), a = pick(['Annen', 'Müdür', 'Kargocu', 'Eski sevgilin', 'Banka', 'Ev sahibin']); return react({ id: `tel${n}${a}`, fam: 'an', say: `${a} arıyor\n${n}. ÇALIŞTA AÇ`, vis: 'ring', n, at: .9 + (n - 1) * .95, win: .9 }); } },
  { k: 'pazar', lv: 3, w: 1.2, f: () => { const b = pick([['Halı', 900], ['Karpuz', 90], ['Ceket', 700], ['Araba', 990], ['Koltuk', 800]]), p = [1, .8, .6, .45, .3].map((q) => Math.round(b[1] * q / 10) * 10), i = int(2, 4), l = p.slice(0, i).map((w) => ({ w: `${w} ₺` })); return stream({ id: `paz${b[0]}${i}`, fam: 'pazar', say: `${UP(b[0])}: ${p[i]} ₺ olunca AL`, each: .95, items: [...l, { w: `${p[i]} ₺`, hit: true }] }); } },
  { k: 'asansor', lv: 2, w: 1.2, f: (x) => { const n = int(3, 9), s = int(0, Math.max(0, n - 5)); const l = []; for (let i = s; i < n; i++) l.push({ w: String(i), fl: 1 }); return stream({ id: 'as' + n, fam: 'pazar', say: `${n}. KATTA BAS`, each: .62 - .1 * x.k, items: [...l, { w: String(n), hit: true, fl: 1 }] }); } },
  { k: 'ritim', lv: 2, w: 2, f: (x) => { const n = int(2, x.round > 5 ? 4 : 3); let p; do { p = Array.from({ length: n }, () => (R() < .5 ? '.' : '-')).join(''); } while (n > 2 && /^(.)\1+$/.test(p)); const v = x.round > 3 ? pick(['', '', ...([...p].reverse().join('') === p ? [] : ['r']), 'h']) : ''; const ad = [...p].map((c) => (c === '.' ? 'KISA' : 'UZUN')).join(' '); return rhythm({ id: `rit${p}${v}`, fam: 'ritim', pat: p, rev: v === 'r', hear: v === 'h', say: v === 'h' ? 'DİNLE,\nAYNISINI BAS' : v === 'r' ? `TERSTEN bas:\n${ad}` : `${ad}\nbas` }); } },
  { k: 'tempo', lv: 2, w: 1.7, f: () => { const b = pick(BT), n = int(4, 6), T = pick([.85, .7, .58]); return beat({ id: `tmp${b[0]}${n}${T}`, fam: 'ritim', say: b[0], e: b[1], n, T }); } },
  { k: 'hikaye', lv: 2, w: 1.8, f: () => { const p = pick(PH), n = pick([2, 4, 4, 3]); return phase({ id: `hik${p.e}${n}`, fam: 'hikaye', say: '', e: p.e, steps: p.s.slice(0, n).map(([w, d]) => ({ w, dn: !!d, d: rnd(1.7, 2.4) })) }); } },
  { k: 'gizlen', lv: 3, w: 1.6, f: () => { const s = pick(SN); return sneak({ id: 'giz' + s[0], fam: 'hikaye', say: s[0], sub: 'Bakmazken tut', e: s, need: rnd(1.9, 2.5) }); } },
  { k: 'yer', lv: 2, w: 1.8, f: () => { const v = pick(['kac', 'iki', 'uc', 'kara', 'mini']), s = pick([1, 1.3]), ph = rnd(0, 7), m = R() < .5 ? 1 : -1;
    if (v === 'kac') return spot({ id: `kac${s}${m}`, fam: 'yer', say: pick(['Düğme kaçıyor, YAKALA', 'Tut şunu!', 'Kaçma, gel buraya']), move: 1, b: (t) => [{ x: Math.sin(t * 2.3 * s + ph) * 1.05 * m, y: Math.cos(t * 1.7 * s + ph) * .45, r: .62, real: true }] });
    if (v === 'mini') return spot({ id: `mini${m}`, fam: 'yer', say: 'Utandı, küçüldü. BUL VE BAS', lim: 3.4, b: () => [{ x: .85 * m, y: ph > 3.5 ? .5 : -.4, r: .26, real: true }] });
    if (v === 'kara') return spot({ id: `kara${m}${ph > 3.5}`, fam: 'yer', say: 'Işık söndü.\nYERİNDE BAS', dark: 1, lim: 3.6, miss: 'Orada değildim', b: () => [{ x: .75 * m, y: ph > 3.5 ? .45 : -.35, r: .55, real: true }] });
    const n = v === 'iki' ? 2 : 3, q = int(0, n - 1), q2 = pick(['kırpan', 'gülen']); return spot({ id: `${v}${q}${q2}`, fam: 'yer', say: `${q2 === 'gülen' ? 'GÜLENE' : 'GÖZ KIRPANA'} BAS`, look: q2, lim: 3.4, b: () => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * (n === 2 ? 1.2 : .92), y: n === 3 && i === 1 ? -.35 : .1, r: n === 2 ? .55 : .43, real: i === q })) }); } },
  { k: 'sahte', lv: 3, w: 1.5, f: () => { const s = pick(SAHTE); return no({ id: 'sah' + s[0], fam: 'tuzak', say: s[0], fake: s[1], lim: 2.9, why: 'Tuzaktı!' }); } },
  { k: 'dur', lv: 1, w: 1.5, f: () => { const d = pick(DUR); return no({ id: 'dur' + d[0], fam: 'tuzak', say: d[0], e: d[1], lim: d[2], why: 'Kıpırdadın' }); } },
  { k: 'lutfen', lv: 3, w: 1.6, f: (x) => { const l = pick(['Bas', '2 kere bas', 'Hadi bas', '3 kere bas']), n = +l[0] || 1, v = R() < .5, q = pick(['Lütfen', 'Zahmet olmazsa', 'Rica etsem']); return (v ? taps : no)({ id: `lut${l}${v}${q}`, fam: 'tuzak', n, say: v ? `${q} ${l.toLocaleLowerCase('tr-TR')}` : l, sub: 'Kibarca istemezse BASMA', why: 'Kibarca istemedi ki', lim: 3 + n * .3 }); } },
  { k: 'diyor', lv: 2, w: 2.2, f: (x) => { if (!x.people.length) return null; const u = pick(x.people), v = R() < .55, n = pick([1, 1, 2, 3]), l = n > 1 ? `${n} KERE BAS` : 'BAS'; return (v ? taps : no)({ id: `diy${u.id}${v}${n}`, fam: 'yuz', n, face: v ? u.id : null, say: v ? `${u.ad} diyor ki:\n${l}` : l, sub: 'Biri demezse BASMA', why: 'Kimse demedi ki', lim: 3 + n * .3 }); } },
  { k: 'tilki', lv: 3, w: 1.9, f: () => { const l = pick(['Bas', 'Hemen bas', 'Bas, can veriyorum', 'Basma', 'Sakın basma', 'Basarsan yanarsın', 'Bas, güven bana', 'Dokunma bile']), p = /basma|yanar|Dokunma/i.test(l); return (p ? taps : no)({ id: 'til' + l, fam: 'tuzak', say: `"${l}"`, sub: 'Tilki hep YALAN söyler', skin: 'fox', why: 'Tilkiye kandın', lim: 3.4 }); } },
  { k: 'bebek', lv: 2, w: 1.2, f: () => { const a = R() < .5, d = pick(['Bebek', 'Dede', 'Nöbetçi']); return a ? no({ id: 'beb0' + d, fam: 'tuzak', say: `${d} uyuyor…`, skin: 'baby', mood: 'uyku', lim: 3, why: `${d} uyandı!` }) : react({ id: 'beb1' + d, fam: 'an', say: `${d} uyanınca BAS`, skin: 'baby', vis: 'sleep', at: rnd(1.8, 3), win: 1, erken: `Sen uyandırdın!`, st: { pre: ['💤', 'Uyuyor'], fake: ['💤', ''], go: ['😭', 'UYANDI!'] } }); } },
  { k: 'kumar', lv: 2, w: 1, fair: 1, f: () => { const v = pick(['hep', 'kutu', 'greed']); if (v === 'hep') return risk({ id: 'hep' + int(1, 3), fam: 'kumar', mode: 'hep', say: 'YA HEP YA HİÇ', sub: 'Bas: +100 ya da −50. Basma: bir şey olmaz', e: '🎰', roll: () => (R() < .5 ? { t: '+100 kazandın!', p: 100 } : { t: '50 puan gitti', p: -50 }) }); if (v === 'kutu') return risk({ id: 'kutu' + int(1, 3), fam: 'kumar', mode: 'kutu', say: 'GİZLİ KUTU', sub: 'Açmak için bas, istemezsen bekle', e: '🎁', roll: () => { const q = R(); return q < .18 ? { t: 'İçinden CAN çıktı!', g: 'can' } : q < .4 ? { t: 'Kalkan çıktı!', g: 'kalkan' } : q < .62 ? { t: 'İki kat puan!', g: 'x2' } : q < .8 ? { t: '+50 puan', p: 50 } : { t: 'Boş çıktı, 30 puan gitti', p: -30 }; } }); return risk({ id: 'greed' + int(1, 3), fam: 'kumar', mode: 'greed', say: 'AÇGÖZLÜLÜK', sub: 'Tuttukça artar, her an kesebilirim', e: '💰' }); } },
];
// Sessiz tur (yalnız yüz) ve yalancı tur (dediğinin tersi)
const sessiz = () => { const m = pick(['gül', 'somurt', 'gül', 'uyku', 'kork', 'gül']), n = m === 'gül' ? pick([1, 1, 2]) : 0; return m === 'gül' ? taps({ id: 'ses' + n, fam: '', n: 1, say: '', mood: 'mutlu', lim: 1.9 }) : no({ id: 'ses' + m, fam: '', say: '', mood: { somurt: 'kızgın', uyku: 'uyku', kork: 'üzgün' }[m], lim: 1.4, why: 'Gülmüyordum' }); };
const YE = EVET.filter((l) => /\bbas\b/i.test(l) && !/basma|yasak|diyor|dedi/i.test(l)), YH = HAYIR.filter((l) => /(^|\s)(basma|dokunma|elleme)/i.test(l) && !/kalsın|desem|bas bas/i.test(l));
const yalan = (x) => (R() < .5 ? nay(x, pick(YE), { why: 'Yalancı turdu, tersini yapacaktın', mood: 'yalan' }) : yes(x, pick(YH), { end: F('Yalancı turdu, basacaktın'), mood: 'yalan' }));

export const MODS = { ters: 'baş aşağı', dus: 'yazı düşer', kor: 'göz kırpan ışık', sal: 'sarsıntı', kay: 'kayan yazı' };
const MODK = Object.keys(MODS), MODOK = new Set(['taps', 'no', 'stream', 'gauge', 'react', 'zone']);
// x: {round, k (0–1 zorluk), people:[{id, ad}], tur, seen:Set, son:[aile…]}
export function make(x) {
  let best = null;
  for (let g = 0; g < 14; g++) {
    let j = null;
    if (x.tur === 'sessiz') return sessiz(); if (x.tur === 'yalan') j = yalan(x);
    else { const l = FAM.filter((f) => f.lv <= x.round && !(x.tur === 'patron' && (f.fair || ['gizlen', 'hikaye', 'sure', 'bilgi', 'hafiza', 'say2', 'tempo'].includes(f.k))) && !(x.tur === 'grup' && !['yuz', 'diyor'].includes(f.k))); let s = R() * l.reduce((a, f) => a + f.w, 0), f = l[0]; for (const q of l) { s -= q.w; if (s <= 0) { f = q; break; } } j = f.f(x); if (j) j.k = f.k; }
    if (!j) continue;
    if (x.tur !== 'grup' && x.tur !== 'yalan' && x.son?.slice(-2).includes(j.fam)) { best = best || j; continue; } // aynı tür üst üste gelmesin
    if (x.tur === 'ters') j.mod = 'ters'; else if (x.round > 3 && MODOK.has(j.kind) && !j.fake && R() < .12 + .2 * x.k) j.mod = pick(MODK);
    if (j.mod) j.id += '~' + j.mod;
    if (!x.seen?.has(j.id)) { best = j; break; } best = j; // görülmemişe öncelik
  }
  return best;
}
