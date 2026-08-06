import { describe, expect, it } from "vitest";
import {
  MAX_RESULTS,
  MIN_QUERY_LENGTH,
  formatNameList,
  normalizeName,
  resolveDestino,
  searchInviteMatches,
} from "../invite-search";

const g = (id: string, name: string, group: string) => ({ id, name, group_id: group });

describe("normalizeName", () => {
  it("remove acentos, baixa a caixa e apara espaços", () => {
    expect(normalizeName("  João ")).toBe("joao");
    expect(normalizeName("ÉMANUELLY")).toBe("emanuelly");
    expect(normalizeName("Conceição")).toBe("conceicao");
  });
});

describe("searchInviteMatches", () => {
  const guests = [
    g("g1", "João Silva", "grupo-a"),
    g("g2", "Maria Silva", "grupo-a"),
    g("g3", "Ana Souza", "grupo-a"),
    g("g4", "Joana Lima", "grupo-b"),
  ];

  it("exige o mínimo de caracteres após normalizar", () => {
    expect(MIN_QUERY_LENGTH).toBe(3);
    expect(searchInviteMatches(guests, "jo")).toEqual([]);
    expect(searchInviteMatches(guests, "  Jo ")).toEqual([]);
    expect(searchInviteMatches(guests, "")).toEqual([]);
  });

  it("casa ignorando acentos e caixa, nos dois sentidos", () => {
    expect(searchInviteMatches(guests, "joao").map((m) => m.guestId)).toEqual(["g1"]);
    expect(searchInviteMatches([g("x", "Joao Prado", "gr")], "JOÃO")).toHaveLength(1);
  });

  it("casa substring em qualquer posição do nome", () => {
    expect(searchInviteMatches(guests, "silva").map((m) => m.guestId)).toEqual(["g1", "g2"]);
  });

  it("monta otherNames com os demais do mesmo convite", () => {
    const [m] = searchInviteMatches(guests, "maria");
    expect(m.name).toBe("Maria Silva");
    expect(m.otherNames).toEqual(["João Silva", "Ana Souza"]);
  });

  it("convite individual tem otherNames vazio", () => {
    const [m] = searchInviteMatches(guests, "joana");
    expect(m.otherNames).toEqual([]);
  });

  it("limita a MAX_RESULTS resultados", () => {
    const many = Array.from({ length: 20 }, (_, i) => g(`id${i}`, `Fulano ${i}`, `gr${i}`));
    expect(searchInviteMatches(many, "fulano")).toHaveLength(MAX_RESULTS);
  });
});

describe("formatNameList", () => {
  it("junta nomes com vírgula e 'e' final", () => {
    expect(formatNameList(["Ana"])).toBe("Ana");
    expect(formatNameList(["Ana", "Bia"])).toBe("Ana e Bia");
    expect(formatNameList(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
  });
});

describe("resolveDestino", () => {
  it("só aceita 'presentes'; o resto cai no convite", () => {
    expect(resolveDestino("presentes")).toBe("/presentes");
    expect(resolveDestino("admin")).toBe("/convite");
    expect(resolveDestino(undefined)).toBe("/convite");
    expect(resolveDestino(["presentes"])).toBe("/convite");
  });
});
