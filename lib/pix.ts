import { normalizeText } from "./text";

/** Campo no formato EMV: identificador + tamanho em dois dígitos + valor. */
function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE, exigido pelo BR Code no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** O BR Code aceita só letras, números e espaço, em maiúsculas e sem acento. */
export function sanitizePixText(value: string, maxLength: number): string {
  return normalizeText(value)
    .replace(/[^a-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, maxLength);
}

export type PixInput = { key: string; name: string; city: string };

/** BR Code estático, sem valor: o convidado escolhe quanto enviar. */
export function buildPixPayload({ key, name, city }: PixInput): string | null {
  const chave = key.trim();
  const recebedor = sanitizePixText(name, 25);
  const cidade = sanitizePixText(city, 15);
  if (!chave || !recebedor || !cidade) return null;

  const merchantAccount = tlv("00", "br.gov.bcb.pix") + tlv("01", chave);
  const base =
    tlv("00", "01") +
    tlv("26", merchantAccount) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("58", "BR") +
    tlv("59", recebedor) +
    tlv("60", cidade) +
    tlv("62", tlv("05", "***"));

  const semCrc = `${base}6304`;
  return semCrc + crc16(semCrc);
}
