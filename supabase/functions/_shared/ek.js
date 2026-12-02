// Türkçe ad ekleri: ünlü uyumu, yumuşama/sertleşme ve kaynaştırma harfiyle.
// ek('Musa','de') → "Musa'da", ek('Gökalp','e') → "Gökalp'e", ek('Lodos','in') → "Lodos'un"
const VOWELS = 'aeıioöuüâîû';
const HARD = 'fsthçşkp';

function parts(name) {
  const w = String(name ?? '').trim();
  const low = w.toLocaleLowerCase('tr-TR');
  const vs = [...low].filter((c) => VOWELS.includes(c));
  let v = vs[vs.length - 1] || 'e';
  if (v === 'â') v = 'a'; if (v === 'î') v = 'i'; if (v === 'û') v = 'u';
  // Kemal, Celal, Bilal, Hilal, Gökalp, Alp gibi adlarda "l" ince okunur: Kemal'e, Gökalp'e
  if (/(al|alp)$/.test(low) && low.length > 2) v = 'e';
  const back = 'aıou'.includes(v);
  const round = 'ouöü'.includes(v);
  const last = low.slice(-1);
  return {
    w,
    A: back ? 'a' : 'e',
    I: back ? (round ? 'u' : 'ı') : (round ? 'ü' : 'i'),
    endsV: VOWELS.includes(last),
    hard: HARD.includes(last),
  };
}

// tür: de (bulunma), den (ayrılma), e (yönelme), i (belirtme), in (tamlayan), le (birliktelik)
export function ek(name, tur) {
  const { w, A, I, endsV, hard } = parts(name);
  if (!w) return w;
  switch (tur) {
    case 'de': return `${w}'${hard ? 't' : 'd'}${A}`;
    case 'den': return `${w}'${hard ? 't' : 'd'}${A}n`;
    case 'e': return `${w}'${endsV ? 'y' : ''}${A}`;
    case 'i': return `${w}'${endsV ? 'y' : ''}${I}`;
    case 'in': return `${w}'${endsV ? 'n' : ''}${I}n`;
    case 'le': return `${w}'${endsV ? 'y' : ''}l${A}`;
    default: return w;
  }
}
