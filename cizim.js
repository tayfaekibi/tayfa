// Boş ekranlar için küçük çizimler (lacivert + mercan, iki temada da okunur)
const N = 'var(--art-navy, #1B3A55)', C = '#FF7A59', L = 'var(--art-soft, #E9E2D9)', W = 'var(--art-paper, #FFFFFF)';

const wrap = (body) => `<svg class="art" viewBox="0 0 160 110" aria-hidden="true">${body}</svg>`;

export const ART = {
  // Takvim ve yelkenli: henüz etkinlik yok
  cal: wrap(`<ellipse cx="80" cy="100" rx="58" ry="6" fill="${L}"/>
    <rect x="38" y="22" width="84" height="70" rx="12" fill="${W}" stroke="${N}" stroke-width="3"/>
    <path d="M38 40 h84" stroke="${N}" stroke-width="3"/><rect x="38" y="22" width="84" height="18" rx="12" fill="${C}"/>
    <rect x="38" y="31" width="84" height="9" fill="${C}"/>
    <path d="M58 14 v16 M102 14 v16" stroke="${N}" stroke-width="4" stroke-linecap="round"/>
    <path d="M80 48 v28 l-14 0 z" fill="${N}"/><path d="M84 52 v24 l11 0 z" fill="${C}"/><path d="M62 80 h36 l-4 5 h-28 z" fill="${N}"/>`),
  // Polaroid fotoğraflar: henüz fotoğraf yok
  photo: wrap(`<ellipse cx="80" cy="100" rx="58" ry="6" fill="${L}"/>
    <g transform="rotate(-10 62 58)"><rect x="30" y="22" width="60" height="70" rx="6" fill="${W}" stroke="${N}" stroke-width="3"/>
      <rect x="37" y="29" width="46" height="42" rx="3" fill="${L}"/><circle cx="72" cy="40" r="6" fill="${C}"/><path d="M38 70 l14-16 10 10 8-7 12 13 z" fill="${N}"/></g>
    <g transform="rotate(8 102 56)"><rect x="72" y="18" width="60" height="70" rx="6" fill="${W}" stroke="${N}" stroke-width="3"/>
      <rect x="79" y="25" width="46" height="42" rx="3" fill="#DCE8F2"/><path d="M80 66 q12-20 22-8 t22-4 v12 z" fill="${C}"/></g>`),
  // Konuşma balonları ve kilit: sohbet boş
  chat: wrap(`<ellipse cx="80" cy="100" rx="58" ry="6" fill="${L}"/>
    <path d="M24 24 h70 a10 10 0 0 1 10 10 v30 a10 10 0 0 1 -10 10 h-46 l-14 12 v-12 h-10 a10 10 0 0 1 -10 -10 v-30 a10 10 0 0 1 10 -10z" fill="${W}" stroke="${N}" stroke-width="3"/>
    <path d="M40 42 h46 M40 54 h30" stroke="${L}" stroke-width="6" stroke-linecap="round"/>
    <path d="M92 50 h46 a8 8 0 0 1 8 8 v22 a8 8 0 0 1 -8 8 h-6 v10 l-12 -10 h-28 a8 8 0 0 1 -8 -8 v-22 a8 8 0 0 1 8 -8z" fill="${C}"/>
    <rect x="108" y="66" width="16" height="13" rx="3" fill="${W}"/><path d="M111 66 v-4 a5 5 0 0 1 10 0 v4" stroke="${W}" stroke-width="3" fill="none"/>`),
  // Zarlar: oyun yok
  game: wrap(`<ellipse cx="80" cy="100" rx="58" ry="6" fill="${L}"/>
    <g transform="rotate(-14 58 60)"><rect x="34" y="36" width="46" height="46" rx="11" fill="${W}" stroke="${N}" stroke-width="3"/>
      <circle cx="47" cy="49" r="4.5" fill="${N}"/><circle cx="57" cy="59" r="4.5" fill="${N}"/><circle cx="67" cy="69" r="4.5" fill="${N}"/></g>
    <g transform="rotate(12 104 54)"><rect x="82" y="30" width="46" height="46" rx="11" fill="${C}"/>
      <circle cx="95" cy="43" r="4.5" fill="${W}"/><circle cx="115" cy="43" r="4.5" fill="${W}"/><circle cx="95" cy="63" r="4.5" fill="${W}"/><circle cx="115" cy="63" r="4.5" fill="${W}"/></g>`),
  // Zil: bildirim yok
  bell: wrap(`<ellipse cx="80" cy="100" rx="50" ry="6" fill="${L}"/>
    <path d="M80 16 a6 6 0 0 1 6 6 v3 a26 26 0 0 1 20 25 v18 l8 10 h-68 l8 -10 v-18 a26 26 0 0 1 20 -25 v-3 a6 6 0 0 1 6 -6z" fill="${W}" stroke="${N}" stroke-width="3"/>
    <circle cx="80" cy="86" r="7" fill="${C}"/><path d="M120 26 q8 10 0 22 M128 20 q12 16 0 34" stroke="${C}" stroke-width="3" fill="none" stroke-linecap="round"/>`),
};
