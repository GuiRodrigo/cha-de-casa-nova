import "server-only";
import { parseMapsCoords, type Coords } from "./maps";

const TIMEOUT_MS = 5000;
/** O campo do admin só deveria receber link do Maps; a allowlist impede que ele
 *  vire um fetch para qualquer host (o corpo nunca volta para a tela, mas o
 *  request sairia da Vercel mesmo assim). */
const HOSTS = ["google.com", "goo.gl", "g.co"];

function hostPermitido(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  return HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

/** A página do Maps traz VÁRIOS pares !3d!4d (lugares vizinhos, viewport,
 *  sugestões) e a regex pegaria o primeiro do documento — um pin errado, sem
 *  sintoma. Por isso só olhamos a URL canônica da página, que aponta o alvo. */
function urlCanonica(html: string): string | null {
  for (const tag of html.match(/<(?:link|meta)\b[^>]*>/gi) ?? []) {
    if (!/rel=["']?canonical\b/i.test(tag) && !/property=["']og:url["']/i.test(tag)) continue;
    const attr = tag.match(/(?:href|content)=["']([^"']+)["']/i);
    if (attr) return attr[1].replace(/&amp;/g, "&");
  }
  return null;
}

/** Link curto (maps.app.goo.gl) não carrega coordenada: é preciso seguir o
 *  redirecionamento e ler a URL final — ou, em último caso, a URL canônica
 *  declarada no HTML. Sem coordenada confiável, devolve null: o site cai no
 *  embed por endereço e o admin vê o aviso. */
export async function resolveMapsCoords(url: string): Promise<Coords | null> {
  const direto = parseMapsCoords(url);
  if (direto) return direto;
  if (!hostPermitido(url)) return null;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (compatible; ChaDeCasaNova/1.0)" },
    });
    if (!res.ok) {
      console.warn(`[maps-resolve] ${url} respondeu ${res.status}`);
      return null;
    }
    const daUrlFinal = parseMapsCoords(res.url);
    if (daUrlFinal) return daUrlFinal;
    if (!res.headers.get("content-type")?.includes("text/html")) return null;
    return parseMapsCoords(urlCanonica(await res.text()));
  } catch (e) {
    // Rede fora, timeout ou resposta estranha: o site cai no embed por endereço.
    console.warn(`[maps-resolve] falha ao resolver ${url}:`, e instanceof Error ? e.message : e);
    return null;
  }
}
