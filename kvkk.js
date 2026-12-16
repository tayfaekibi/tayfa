// KVKK metinleri (v2). Aydınlatma metni ile açık rıza metni ayrı belgelerdir (Kurul'un 2026/347 sayılı ilke kararı).
// Uygulama içinde veri sorumlusunun adı ve e-postası sunucudan gelir; GitHub'daki dosyalarda kimsenin adı yoktur.
export const KVKK_VERSION = 'v2';
export const KVKK_DATE = '17 Aralık 2026';

const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function controllerHtml(ctrl) {
  if (ctrl && ctrl.length) {
    return ctrl.map((c) => `<b>${e(c.name)}</b>${c.email ? ` · <a href="mailto:${e(c.email)}">${e(c.email)}</a>` : ''}`).join('<br>')
      + '<br><span class="kv-note">Grubun yöneticisi olarak verilerinizin hangi amaçla ve nasıl işleneceğini belirleyen kişidir.</span>';
  }
  return 'Sizi gruba davet eden ve grubu yöneten kişidir (grup yöneticisi). Adı ve e-posta adresi, uygulamaya giriş yaptıktan sonra bu metnin uygulama içindeki hâlinde gösterilir.';
}

// ---- Aydınlatma metni (KVKK m.10 ve Aydınlatma Yükümlülüğü Tebliği)
export function aydinlatmaHtml(ctrl = null) {
  return `<h1>Kişisel Verilerin Korunması Aydınlatma Metni</h1>
<p class="kv-ver">Sürüm ${KVKK_VERSION} · ${KVKK_DATE}</p>
<p>Tayfa, birbirini gerçek hayatta tanıyan küçük ve kapalı bir arkadaş grubunun kendi içinde etkinlik planlaması, sohbet etmesi, anı paylaşması ve oyun oynaması için hazırlanmış, ticari olmayan bir uygulamadır. Reklam yoktur, ücret alınmaz, verileriniz satılmaz. Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu'nun (KVKK) 10. maddesi uyarınca verilerinizin nasıl işlendiğini anlatır.</p>

<h2>1. Veri sorumlusu</h2>
<p>${controllerHtml(ctrl)}</p>

<h2>2. Hangi kişisel veriler işlenir?</h2>
<ul>
<li><b>Kimlik ve iletişim:</b> adınız (grupta görünen ad) ve e-posta adresiniz. Şifreniz yalnızca geri çevrilemeyen şifrelenmiş (özetlenmiş) hâliyle tutulur; grup yöneticisi dâhil kimse göremez.</li>
<li><b>Grup içi kullanım:</b> önerdiğiniz ve katıldığınız etkinlikler, katılım ve "yoldayım" gibi durum bildirimleriniz, etkinlik yorumlarınız, mesajlara ve fotoğraflara bıraktığınız ifadeler (emoji), çevrimiçi olup olmadığınız ve oyun aradığınız bilgisi.</li>
<li><b>Oyunlar:</b> tavla, King, Batak, Okey, 101 ve hızlı oyunlardaki hamleleriniz, puanlarınız, sonuçlarınız ve rekorlarınız; masa sohbetindeki mesajlarınız.</li>
<li><b>Günün sorusu:</b> verdiğiniz cevaplar ve doğru/yanlış sonuçları; bunlardan hesaplanan "Haftanın entelektüeli" ve "Haftanın oyuncusu" unvanları.</li>
<li><b>Hatırlatıcılar:</b> kendiniz için kurduğunuz hatırlatıcılar. Bunları yalnızca siz görürsünüz.</li>
<li><b>Fotoğraflar ve konumları:</b> grup yöneticisinin yüklediği anı fotoğrafları, fotoğrafların tarihi ve çekildiği ya da albüme verilen yer. Fotoğraf dosyalarının içindeki gizli bilgiler (cihaz modeli, hassas konum vb.) yükleme sırasında silinir. Bir fotoğrafta görünmeniz ve fotoğrafların konumunun haritada gösterilmesi için ayrıca <b>açık rızanız</b> istenir.</li>
<li><b>Kişi fotoğrafı:</b> grup yöneticisinin, uygulamada adınızın baş harfi yerine görünmesi için seçtiği küçük yüz fotoğrafınız. Yalnızca <b>açık rıza</b> verirseniz diğer üyelere gösterilir; vermezseniz baş harfiniz görünür. Bu fotoğraf kimlik tespiti ya da yüz tanıma için kullanılmaz.</li>
<li><b>Sohbet:</b> yazılı mesajlarınız, sesli mesajlarınız, "Anlık" fotoğraflarınız ve sohbette paylaştığınız konumlar. Bunların hepsi telefonunuzda <b>uçtan uca şifrelenir</b>; sunucuda yalnızca okunamayan şifreli hâli bulunur. Grup yöneticisi dâhil hiç kimse mesajlarınızı sunucudan okuyamaz.</li>
<li><b>Canlı ses:</b> oyunlardaki canlı sesli konuşma telefonlar arasında doğrudan ve şifreli kurulur; kaydedilmez, sunucuya gitmez.</li>
<li><b>Anlık konum:</b> haritadaki "bulunduğum yer" özelliği konumunuzu yalnızca kendi telefonunuzda gösterir; sunucuya gönderilmez.</li>
<li><b>Teknik veriler:</b> bildirim gönderebilmek için telefonunuzun bildirim adresi ve bildirim açık/kapalı durumu; sohbet şifrelemesi için cihazınızın şifreleme anahtarının herkese açık kısmı; bu metne ve açık rızaya verdiğiniz yanıtların tarihi ve sürümü. Bağlantı sırasında IP adresiniz altyapı sağlayıcısı tarafından teknik olarak görülür.</li>
</ul>
<p>Özel nitelikli kişisel veriler (sağlık, din, siyasi görüş vb.) uygulama tarafından istenmez ve işlenmez. Lütfen bu tür bilgileri paylaşmayın.</p>

<h2>3. Verileriniz hangi amaçlarla işlenir?</h2>
<ul>
<li>Hesabınızın oluşturulması, gruba katılmanız ve grup yöneticisinin onayı,</li>
<li>Etkinliklerin planlanması, sohbet, anı fotoğraflarının paylaşılması ve oyunların oynanması,</li>
<li>Size ve gruba bildirim gönderilmesi,</li>
<li>Uygulamanın güvenliğinin sağlanması ve kötüye kullanımın önlenmesi,</li>
<li>KVKK'dan doğan yükümlülüklerin yerine getirilmesi ve onaylarınızın ispatı.</li>
</ul>
<p>Verileriniz profilleme, reklam, pazarlama ya da satış amacıyla kullanılmaz.</p>

<h2>4. Kişisel veri toplamanın yöntemi ve hukuki sebebi</h2>
<p>Verileriniz uygulama üzerinden, tamamen elektronik ortamda toplanır: bir kısmını siz girersiniz (ad, e-posta, mesaj, etkinlik vb.), bir kısmı uygulamayı kullanırken kendiliğinden oluşur (oyun hamlesi, puan, bildirim adresi vb.); anı fotoğrafları ve kişi fotoğrafları grup yöneticisi tarafından yüklenir.</p>
<ul>
<li><b>KVKK m.5/2-c</b> (bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması): üyelik ve uygulamanın sunduğu işlevler,</li>
<li><b>KVKK m.5/2-f</b> (veri sorumlusunun meşru menfaati): güvenlik, kötüye kullanımın önlenmesi, teknik kayıtlar,</li>
<li><b>KVKK m.5/2-ç</b> (hukuki yükümlülük): onay kayıtlarının tutulması ve başvurularınızın cevaplanması,</li>
<li><b>KVKK m.5/1</b> (açık rıza): fotoğraflarda görünmeniz, fotoğraf konumlarının haritada gösterilmesi ve kişi fotoğrafınızın gösterilmesi. Bunlar ayrı bir <b>Açık Rıza Metni</b> ile istenir ve isteğe bağlıdır.</li>
</ul>

<h2>5. Verileriniz kimlere ve hangi amaçla aktarılır?</h2>
<ul>
<li><b>Grup üyeleri:</b> verilerinizi yalnızca aynı grubun onaylı üyeleri, uygulamanın izin verdiği ölçüde görür. Gruptan çıkarılan kişinin erişimi hemen kesilir.</li>
<li><b>Altyapı sağlayıcısı (veri işleyen):</b> veritabanı, dosya depolama ve sunucu işlemleri Supabase Inc. tarafından sağlanır. Veriler Supabase'in <b>Almanya'daki (Frankfurt, Avrupa Birliği) sunucularında</b> saklanır; bu nedenle verileriniz <b>yurt dışında</b> tutulmaktadır. Supabase verilere yalnızca hizmeti sunmak için erişebilir; şifreli sohbet içeriklerini okuyamaz.</li>
<li><b>Uygulama dosyaları:</b> uygulamanın kendisi GitHub üzerinden yayınlanır; orada hiçbir kişisel veri bulunmaz.</li>
<li><b>Bildirim servisleri:</b> telefonunuza bildirim ulaştırmak için Apple, Google ya da tarayıcınızın bildirim servisi kullanılır. Bu servisler bildirim içeriğini şifreli olarak taşır.</li>
<li><b>Yalnızca IP adresinizi görebilen servisler:</b> uygulama bazı içerikleri doğrudan bu servislerden yükler; bu sırada telefonunuzun IP adresi teknik olarak onlara ulaşır, başka hiçbir bilginiz gönderilmez: harita görüntüleri (Esri, OpenFreeMap), hava durumu (Open-Meteo), adres arama (OpenStreetMap), yazı tipi (Google Fonts), canlı ses bağlantısının kurulması (Google STUN sunucusu), radyo listesi (radio-browser.info) ve dinlediğiniz radyo yayıncısı. Bu servislerin bir kısmı yurt dışındadır.</li>
</ul>
<p>Verileriniz bunlar dışında hiç kimseyle paylaşılmaz; yasal bir zorunluluk olmadıkça resmî kurumlara da verilmez.</p>

<h2>6. Ne kadar süre saklanır?</h2>
<ul>
<li>Hesap, etkinlik, oyun ve puan kayıtları: hesabınız açık olduğu sürece.</li>
<li>Şifreli sohbet mesajları ve sesli mesajlar: sunucuda en fazla 30 gün.</li>
<li>"Anlık" fotoğraflar: herkes bir kez açınca, en geç 24 saat sonra silinir.</li>
<li>Uygulama içi bildirim kutusu: 1 gün.</li>
<li>Hızlı oyun rekorları ve haftalık unvanlar: her pazartesi 00:00'da yeniden başlar.</li>
<li>Onay kayıtları: hesabınız açık olduğu sürece (ispat için).</li>
<li>Hesabınızın silinmesini istediğinizde hesabınız ve size bağlı bütün kayıtlar silinir. Grup yöneticisinin yüklediği anı fotoğrafları grubun ortak anısı olarak kalır; içinde göründüğünüz bir fotoğrafın kaldırılmasını ayrıca isteyebilirsiniz.</li>
</ul>

<h2>7. Verilerinizi nasıl koruyoruz?</h2>
<p>Sohbet uçtan uca şifrelidir; bütün bağlantılar şifreli (HTTPS) kurulur; her veritabanı tablosunda satır düzeyinde erişim kuralları (RLS) vardır ve kimse başka bir grubun verisini göremez; fotoğraflar uygulama içinden indirilemez; uygulamanın altyapı ve kod hesapları (Supabase, GitHub) iki adımlı doğrulamayla korunur.</p>

<h2>8. Haklarınız (KVKK m.11)</h2>
<p>Veri sorumlusuna başvurarak:</p>
<ol>
<li>Kişisel verilerinizin işlenip işlenmediğini öğrenme,</li>
<li>İşlenmişse buna ilişkin bilgi talep etme,</li>
<li>İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,</li>
<li>Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
<li>Eksik veya yanlış işlenmişse düzeltilmesini isteme,</li>
<li>KVKK m.7'deki şartlar çerçevesinde silinmesini veya yok edilmesini isteme,</li>
<li>Düzeltme, silme veya yok etme işlemlerinin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,</li>
<li>İşlenen verilerin münhasıran otomatik sistemlerle analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme,</li>
<li>Kanuna aykırı işleme sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme</li>
</ol>
<p>haklarına sahipsiniz. Açık rızanızı da dilediğiniz zaman, gerekçe göstermeden <b>Profil → Gizlilik</b> bölümünden geri alabilirsiniz.</p>
<p><b>Başvuru:</b> taleplerinizi veri sorumlusuna uygulama içinden mesajla ya da yukarıdaki e-posta adresine yazılı olarak iletebilirsiniz. Başvurunuz en geç 30 gün içinde ücretsiz olarak cevaplanır. Cevabı yetersiz bulursanız ya da süresinde cevap alamazsanız Kişisel Verileri Koruma Kurulu'na şikâyette bulunabilirsiniz.</p>

<h2>9. Grup kuralı</h2>
<p>Grupta paylaşılan fotoğraf, mesaj ve bilgiler grup içinde kalır. Lütfen bunların ekran görüntüsünü alıp grup dışındaki kişilerle paylaşmayın; başkalarının kişisel verilerini paylaşmanın sorumluluğu paylaşan kişiye aittir.</p>

<h2>10. Değişiklikler</h2>
<p>Bu metin değişirse uygulamayı bir sonraki açışınızda yeni hâli size gösterilir ve okuduğunuzu onaylamanız istenir.</p>`;
}

// ---- Açık rıza metni (KVKK m.3/1-a ve m.5/1): belirli konuya ilişkin, bilgilendirmeye dayanan, özgür irade
export const RIZA = [
  {
    key: 'foto',
    title: 'Fotoğraflarda görünmem ve konumlarının haritada gösterilmesi',
    body: 'Grup yöneticisinin yüklediği anı fotoğraflarında görünmeme ve bu fotoğrafların çekildiği yerin, grubun Anılar haritasında ve albümlerinde grup üyelerine gösterilmesine açık rıza veriyorum.',
    no: 'Onaylamazsan: grup yöneticisine, içinde göründüğün fotoğrafları yüklememesi gerektiği bildirilir. Diğer her şey aynen çalışır.',
  },
  {
    key: 'yuz',
    title: 'Kişi fotoğrafımın gösterilmesi',
    body: 'Grup yöneticisinin seçtiği küçük yüz fotoğrafımın, uygulamada adımın baş harfi yerine (kişi dairelerinde, sohbette, oyunlarda ve rekorlarda) grup üyelerine gösterilmesine açık rıza veriyorum.',
    no: 'Onaylamazsan: fotoğrafın yerine adının baş harfi görünür.',
  },
];

export function rizaHtml() {
  return `<h1>Açık Rıza Metni</h1>
<p class="kv-ver">Sürüm ${KVKK_VERSION} · ${KVKK_DATE}</p>
<p class="kv-free">Bu rızalar isteğe bağlıdır. Onaylamasan da uygulamanın tamamını kullanmaya devam edebilirsin.</p>
<p>Aydınlatma Metni'nde anlatılan işlemlerin büyük bölümü için rızana gerek yoktur. Aşağıdaki iki konu ise yalnızca senin açık rızanla yapılır. Her birini ayrı ayrı onaylayabilir ya da onaylamayabilirsin. Verdiğin rızayı dilediğin zaman, gerekçe göstermeden <b>Profil → Gizlilik</b> bölümünden geri alabilirsin; geri almak, o zamana kadar yapılan işlemleri etkilemez.</p>
${RIZA.map((r, i) => `<h2>${i + 1}. ${r.title}</h2><p>${r.body}</p><p class="kv-note">${r.no}</p>`).join('')}`;
}
