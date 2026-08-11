import type { PhotoSlot } from "./image-crop";
import type { Database } from "./supabase/types";

export type SettingsRow = Database["public"]["Tables"]["settings"]["Row"];

/**
 * Cada slot é dono exclusivo de duas colunas: o recorte exibido e o original
 * que o gerou. Nenhuma coluna é compartilhada — é isso que permite apagar o
 * arquivo antigo do Storage sem risco de derrubar a foto de outro slot.
 */
export type SlotColumns = { url: keyof SettingsRow; source: keyof SettingsRow };

export const SLOT_COLUMNS: Record<PhotoSlot, SlotColumns> = {
  "hero-mobile": { url: "hero_image_mobile_url", source: "hero_image_mobile_source_url" },
  "hero-desktop": { url: "hero_image_url", source: "hero_image_source_url" },
  "home-mobile": { url: "home_image_mobile_url", source: "home_image_mobile_source_url" },
  "home-desktop": { url: "home_image_url", source: "home_image_source_url" },
  favicon: { url: "favicon_url", source: "favicon_source_url" },
};

export function isPhotoSlot(value: string): value is PhotoSlot {
  return Object.prototype.hasOwnProperty.call(SLOT_COLUMNS, value);
}

/**
 * Enquanto uma das variantes estiver vazia, a outra serve as duas telas.
 * É o que mantém as fotos já cadastradas funcionando sem migração de dado.
 */
export function pickPhotoSources(
  mobile: string | null,
  desktop: string | null
): { mobile: string | null; desktop: string | null } {
  return { mobile: mobile ?? desktop, desktop: desktop ?? mobile };
}

export const PHOTO_GROUPS: { title: string; mobile: PhotoSlot; desktop: PhotoSlot }[] = [
  { title: "Foto da capa", mobile: "hero-mobile", desktop: "hero-desktop" },
  { title: "Foto da home", mobile: "home-mobile", desktop: "home-desktop" },
];
