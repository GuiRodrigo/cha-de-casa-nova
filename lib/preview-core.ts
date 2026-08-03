import type { Database } from "./supabase/types";

type GuestRow = Database["public"]["Tables"]["guests"]["Row"];

export const PREVIEW_GUEST_ID = "00000000-0000-4000-8000-000000000001";
const PREVIEW_GROUP_ID = "00000000-0000-4000-8000-000000000002";
const PREVIEW_TS = "2026-01-01T00:00:00.000Z";

export function makePreviewInvite(): { invite: { id: string; name: string }; members: GuestRow[] } {
  return {
    invite: { id: PREVIEW_GROUP_ID, name: "Convidado(a)" },
    members: [{
      id: PREVIEW_GUEST_ID,
      group_id: PREVIEW_GROUP_ID,
      name: "Convidado(a)",
      confirmed_at: null,
      declined_at: null,
      created_at: PREVIEW_TS,
      updated_at: PREVIEW_TS,
    }],
  };
}
