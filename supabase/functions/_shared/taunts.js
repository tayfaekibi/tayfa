// Tavlada eli (ya da maçı) kazananın seçip gönderebileceği laflar. {isim}: kaybedenin adı.
export const HAND_TAUNTS = [
  "Her Firavun'un bir Musa'sı vardır 😎",
  'Zar senin, oyun benim.',
  'Kapıları kapattım, çayımı söyle ☕',
  'Taşlarını topla, evine git 🏠',
  'Mars yemedin, şükret 🙏',
  '{isim}, tavla kitabını tersten mi okudun? 📖',
  'Ustaya saygı 🫡',
  'Gele gele seni buldu.',
  'Bu zarla ancak kızma birader oynarsın 🎲',
  'Pul gibi dağıldın 🍂',
  'Bir çay daha söyle, bu iş uzun sürecek.',
  'Kahvehanede seni böyle anlatacaklar 😂',
];
export const MATCH_TAUNTS = [
  'Şampiyon geldi, yol verin 👑',
  'Bugünlük bu kadar, imzalarımı kapıdan alın ✍️',
  'Masa benim, çay benden ☕',
];
export const TAUNT_SECONDS = 15;
export const tauntText = (match, i, loserFirst) =>
  String((match ? MATCH_TAUNTS : HAND_TAUNTS)[i] ?? '').replace('{isim}', loserFirst || 'Rakip');
