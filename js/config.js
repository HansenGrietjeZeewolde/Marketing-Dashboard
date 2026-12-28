// Publieke instellingen. De publishable key mag in de browser staan: wat
// iemand mag zien, regelt de database (Row Level Security), niet deze sleutel.
export const SUPABASE_URL = 'https://saitgqruilgryftbxhtk.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_MJje5W5oNe5C3Ryhj6Or5Q_xenCR8sy';
export const TIMEZONE = 'Europe/Amsterdam';
// Advertenties aan of uit, op één plek. Uit: het tabblad toont alleen "Binnenkort", de keuzes
// Advertenties en Organisch zijn uitgegrijsd en er worden geen advertentiecijfers geladen. Het
// ophalen bij Meta loopt gewoon door. Op de branch feature/advertenties staat dit op true.
export const ADVERTENTIES_AAN = false;
