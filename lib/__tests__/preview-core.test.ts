import { describe, expect, it } from "vitest";
import { PREVIEW_GUEST_ID, makePreviewInvite } from "../preview-core";

describe("makePreviewInvite", () => {
  it("cria convite fictício com um membro sem respostas", () => {
    const p = makePreviewInvite();
    expect(p.members).toHaveLength(1);
    expect(p.members[0].id).toBe(PREVIEW_GUEST_ID);
    expect(p.members[0].group_id).toBe(p.invite.id);
    expect(p.invite.name).toBe("Convidado(a)");
    expect(p.members[0].confirmed_at).toBeNull();
    expect(p.members[0].declined_at).toBeNull();
  });

  it("é determinístico", () => {
    expect(makePreviewInvite()).toEqual(makePreviewInvite());
  });
});
