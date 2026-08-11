import { describe, expect, it } from "vitest";
import {
  CROP_TARGETS,
  MAX_SOURCE_EDGE,
  checkSourceResolution,
  computeOutputSize,
  fitWithinMaxEdge,
  type PhotoSlot,
} from "../image-crop";

const SLOTS = Object.keys(CROP_TARGETS) as PhotoSlot[];

describe("CROP_TARGETS", () => {
  it("tem maxHeight coerente com maxWidth e aspect em todos os alvos", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(Math.round(t.maxWidth / t.aspect), slot).toBe(t.maxHeight);
    }
  });

  it("abre o preview pelo formato do próprio recorte", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(t.previewFrames.length, slot).toBeGreaterThan(0);
      expect(t.previewFrames[0].aspect, slot).toBe(t.aspect);
    }
  });

  it("nunca pede mais resolução de origem do que a largura de saída", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(t.minSourceWidth, slot).toBeLessThanOrEqual(t.maxWidth);
    }
  });
});

describe("computeOutputSize", () => {
  it("limita a saída ao alvo quando o recorte é maior", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(computeOutputSize(6000, 2000, t)).toEqual({ width: 2400, height: 800 });
  });

  it("não amplia recorte menor que o alvo", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(computeOutputSize(1200, 400, t)).toEqual({ width: 1200, height: 400 });
  });

  it("usa a dimensão mais apertada quando o recorte vem fora de proporção", () => {
    const t = CROP_TARGETS["hero-desktop"];
    // altura 300 comporta no máximo 900 de largura em 3:1
    expect(computeOutputSize(1500, 300, t)).toEqual({ width: 900, height: 300 });
  });

  it("deriva a altura da largura pelo alvo, arredondando para o inteiro mais próximo", () => {
    // Invariante universal: vale em qualquer tamanho, inclusive nos minúsculos,
    // onde o inteiro simplesmente não consegue representar a proporção exata.
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      for (const [w, h] of [[137, 91], [999, 333], [4001, 3000], [12, 9]]) {
        const out = computeOutputSize(w, h, t);
        expect(Math.abs(out.height - out.width / t.aspect), `${slot} ${w}x${h}`).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it("fica a menos de 1% da proporção do alvo em tamanhos reais de foto", () => {
    // Só aqui a proporção visível importa: recorte de verdade tem centenas de pixels.
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      for (const [w, h] of [[1200, 900], [999, 333], [4001, 3000]]) {
        const out = computeOutputSize(w, h, t);
        const erroRelativo = Math.abs(out.width / out.height - t.aspect) / t.aspect;
        expect(erroRelativo, `${slot} ${w}x${h}`).toBeLessThan(0.01);
      }
    }
  });

  it("devolve inteiros positivos, sem meio pixel", () => {
    const out = computeOutputSize(1119, 799, CROP_TARGETS["home-mobile"]);
    expect(Number.isInteger(out.width)).toBe(true);
    expect(Number.isInteger(out.height)).toBe(true);
    expect(out.width).toBeGreaterThan(0);
    expect(out.height).toBeGreaterThan(0);
  });

  it("nunca colapsa para zero com recorte minúsculo", () => {
    expect(computeOutputSize(0.4, 0.4, CROP_TARGETS["hero-desktop"])).toEqual({ width: 1, height: 1 });
  });
});

describe("fitWithinMaxEdge", () => {
  it("deixa intacta a imagem que já cabe", () => {
    expect(fitWithinMaxEdge(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });

  it("reduz pelo maior lado, preservando a proporção", () => {
    expect(fitWithinMaxEdge(4000, 3000)).toEqual({ width: 2400, height: 1800 });
  });

  it("reduz pelo lado maior mesmo em retrato", () => {
    expect(fitWithinMaxEdge(3000, 4000)).toEqual({ width: 1800, height: 2400 });
  });

  it("respeita um limite passado explicitamente", () => {
    expect(fitWithinMaxEdge(1000, 500, 250)).toEqual({ width: 250, height: 125 });
  });

  it("usa MAX_SOURCE_EDGE por padrão", () => {
    expect(fitWithinMaxEdge(MAX_SOURCE_EDGE * 2, MAX_SOURCE_EDGE * 2).width).toBe(MAX_SOURCE_EDGE);
  });
});

describe("checkSourceResolution", () => {
  it("silencia quando o recorte tem resolução suficiente", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(checkSourceResolution(t.minSourceWidth, t)).toBeNull();
    expect(checkSourceResolution(t.minSourceWidth + 1, t)).toBeNull();
  });

  it("avisa quando o recorte fica abaixo do mínimo", () => {
    const t = CROP_TARGETS["hero-desktop"];
    const aviso = checkSourceResolution(t.minSourceWidth - 1, t);
    expect(aviso).toMatch(/resolução/i);
  });
});
