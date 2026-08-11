import { describe, expect, it } from "vitest";
import { parseMapsCoords } from "../maps";

describe("parseMapsCoords", () => {
  it("lê o formato @lat,lng,zoom da URL longa", () => {
    const r = parseMapsCoords(
      "https://www.google.com/maps/search/Rua+F+263/@-19.812598,-44.018295,14z?hl=pt-BR"
    );
    expect(r).toEqual({ lat: -19.812598, lng: -44.018295 });
  });

  it("prefere !3d!4d ao @, por ser o ponto e não o centro do mapa", () => {
    const r = parseMapsCoords(
      "https://www.google.com/maps/place/Casa/@-19.80,-44.00,17z/data=!3m1!4b1!4m5!3d-19.812598!4d-44.018295"
    );
    expect(r).toEqual({ lat: -19.812598, lng: -44.018295 });
  });

  it("lê coordenada passada em q=", () => {
    expect(parseMapsCoords("https://maps.google.com/?q=-19.8126,-44.0183")).toEqual({
      lat: -19.8126,
      lng: -44.0183,
    });
  });

  it("acha coordenada dentro de um trecho de HTML", () => {
    const html = `<meta content="https://maps.google.com/maps/api/staticmap?center=-19.8126,-44.0183&zoom=17">`;
    expect(parseMapsCoords(html)).toEqual({ lat: -19.8126, lng: -44.0183 });
  });

  it("devolve null para link curto ainda não resolvido", () => {
    expect(parseMapsCoords("https://maps.app.goo.gl/WozL9TmCr4ptXAxR7")).toBeNull();
  });

  it("devolve null para entrada vazia ou ausente", () => {
    expect(parseMapsCoords("")).toBeNull();
    expect(parseMapsCoords(null)).toBeNull();
    expect(parseMapsCoords(undefined)).toBeNull();
  });

  it("rejeita coordenada fora de faixa", () => {
    expect(parseMapsCoords("https://x/@-91.0,-44.0,15z")).toBeNull();
    expect(parseMapsCoords("https://x/?q=10.0,181.5")).toBeNull();
  });

  it("rejeita a ilha nula (0,0), que na prática significa falha de leitura", () => {
    expect(parseMapsCoords("https://x/@0,0,15z")).toBeNull();
  });
});
