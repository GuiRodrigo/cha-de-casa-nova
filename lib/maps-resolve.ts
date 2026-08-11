import "server-only";
import { parseMapsCoords, type Coords } from "./maps";

const TIMEOUT_MS = 5000;

/** Link curto (maps.app.goo.gl) não carrega coordenada: é preciso seguir o
 *  redirecionamento e ler a URL final — ou, em último caso, o próprio HTML. */
export async function resolveMapsCoords(url: string): Promise<Coords | null> {
  const direto = parseMapsCoords(url);
  if (direto) return direto;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (compatible; ChaDeCasaNova/1.0)" },
    });
    const daUrlFinal = parseMapsCoords(res.url);
    if (daUrlFinal) return daUrlFinal;
    return parseMapsCoords(await res.text());
  } catch {
    // Rede fora, timeout ou resposta estranha: o site cai no embed por endereço.
    return null;
  }
}
