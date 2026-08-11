export type Coords = { lat: number; lng: number };

const NUM = String.raw`(-?\d+(?:\.\d+)?)`;
// !3d!4d é o ponto exato do lugar; @ é o centro do mapa; q=/ll=/center= aparecem em links montados à mão.
const PADROES = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`[?&](?:q|query|ll|center)=${NUM},${NUM}`),
];

export function parseMapsCoords(input: string | null | undefined): Coords | null {
  if (!input) return null;
  for (const padrao of PADROES) {
    const m = input.match(padrao);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    const valido =
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      !(lat === 0 && lng === 0);
    if (valido) return { lat, lng };
  }
  return null;
}
