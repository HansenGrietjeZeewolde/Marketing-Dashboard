// =====================================================================
// Vanaf welke maand elk cijfer compleet is, per kanaal. Dit is de enige plek waar dat staat:
// het rekenwerk (data.js) en de toelichting op het scherm gebruiken allebei deze lijst.
// Een eerdere maand ontbreekt bij Meta of bestaat uit een paar dagen, en telt dus niet mee.
// =====================================================================
export const BEGIN = {
  facebook: { followers: '2025-01', views: '2025-01', reach: '2025-05', interactions: '2025-09' },
  instagram: { followers: '2025-11', views: '2025-09', reach: '2025-01', interactions: '2025-09' }
};

// Vanaf welke maand de weergaven per post kloppen. Eerder geeft Meta te lage getallen.
export const POSTWEERGAVEN = (location, platform) => (location === 'hg' && platform === 'instagram' ? '2024-07' : '2025-01');

const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const NAAM = { facebook: 'Facebook', instagram: 'Instagram' };
const lang = (m) => `${MAAND[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

// "Instagram telt mee vanaf juli 2026", alleen als dat een van de gekozen maanden raakt; anders ''.
export function beginTekst(cijfer, platform, months) {
  const eerste = [...months].sort()[0];
  const laat = Object.keys(BEGIN).filter((pl) => (platform === 'samen' || pl === platform) && BEGIN[pl][cijfer] > eerste);
  if (!laat.length) return '';
  const [a, b] = laat.map((pl) => BEGIN[pl][cijfer]);
  if (a === b) return `Facebook en Instagram tellen mee vanaf ${lang(a)}`;
  return laat.map((pl) => `${NAAM[pl]} telt mee vanaf ${lang(BEGIN[pl][cijfer])}`).join(' · ');
}
