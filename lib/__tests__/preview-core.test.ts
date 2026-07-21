import { describe, expect, it } from "vitest";
import { PREVIEW_GUEST_ID, makePreviewGuest } from "../preview-core";

describe("makePreviewGuest", () => {
  it("cria convidado fictício sem respostas", () => {
    const g = makePreviewGuest();
    expect(g.id).toBe(PREVIEW_GUEST_ID);
    expect(g.name).toBe("Convidado(a)");
    expect(g.confirmed_at).toBeNull();
    expect(g.declined_at).toBeNull();
  });

  it("é determinístico", () => {
    expect(makePreviewGuest()).toEqual(makePreviewGuest());
  });
});
