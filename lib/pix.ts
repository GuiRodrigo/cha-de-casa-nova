import { normalizeText } from "./text";

const encoder = new TextEncoder();

/**
 * Campo no formato EMV: identificador + tamanho em dois dígitos + valor.
 * O tamanho conta BYTES UTF-8, não unidades UTF-16: uma chave de e-mail com
 * acento (`joão@exemplo.com`) ocupa 17 bytes para 16 code units, e declarar 16
 * desalinharia todos os campos seguintes na leitura do banco.
 */
function tlv(id: string, value: string): string {
  return id + String(encoder.encode(value).length).padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE, exigido pelo BR Code no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  // Também sobre os bytes UTF-8, pelo mesmo motivo do `tlv`. Para ASCII o
  // resultado é idêntico ao de percorrer caractere a caractere.
  const bytes = encoder.encode(payload);
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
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

export type PixKeyResult = { ok: true; key: string } | { ok: false; error: string };

/**
 * Maior chave que cabe no BR Code. O gargalo NÃO é o campo `01` (que só
 * estouraria os dois dígitos de tamanho acima de 95 bytes), e sim o campo `26`
 * que o embrulha, limitado a 99 bytes:
 *   18 (`0014br.gov.bcb.pix`) + 4 (cabeçalho `01` + tamanho) + chave <= 99
 * ou seja, chave <= 77 bytes — que é também o limite do padrão para chave de
 * e-mail. Com 78 o campo `26` passa de 99 e o payload sai corrompido.
 */
const MAX_BYTES_CHAVE = 77;

const so = (valor: string, regex: RegExp) => valor.replace(regex, "");

/**
 * Valida a chave conforme o tipo e devolve a forma que os bancos aceitam.
 * Máscara digitada pelo admin (`123.456.789-00`) é normalizada, não recusada —
 * o que não dá para consertar sozinho vira erro com o formato esperado.
 */
export function normalizePixKey(raw: string, type: string): PixKeyResult {
  const chave = raw.trim();
  if (!chave) return { ok: false, error: "Informe a chave Pix." };
  // Caractere de controle nunca é válido e passaria despercebido na tela.
  if (/[\p{Cc}\p{Cf}]/u.test(chave)) {
    return { ok: false, error: "A chave Pix tem caracteres inválidos. Digite de novo." };
  }

  let normalizada: string;
  switch (type) {
    case "cpf": {
      const digitos = so(chave, /\D/g);
      if (digitos.length !== 11) {
        return { ok: false, error: "A chave CPF precisa ter 11 dígitos. Exemplo: 123.456.789-00." };
      }
      normalizada = digitos;
      break;
    }
    case "cnpj": {
      const digitos = so(chave, /\D/g);
      if (digitos.length !== 14) {
        return { ok: false, error: "A chave CNPJ precisa ter 14 dígitos. Exemplo: 12.345.678/0001-90." };
      }
      normalizada = digitos;
      break;
    }
    case "celular": {
      // DDI escrito à mão que não seja o do Brasil: o DICT aceita telefone
      // estrangeiro, mas nós não sabemos normalizar. Sem esta guarda,
      // `+1 415 555 0123` viraria `+5514155550123` — outra chave, plausível e
      // errada, gravada sem aviso nenhum.
      if (chave.startsWith("+") && !chave.replace(/\s/g, "").startsWith("+55")) {
        return {
          ok: false,
          error: "Só dá para cadastrar celular do Brasil (+55). Exemplo: (11) 99999-9999.",
        };
      }
      const digitos = so(chave, /\D/g);
      // 10 ou 11 dígitos = DDD + número, falta o código do país.
      // 12 ou 13 começando com 55 = já veio com o código do país.
      const comPais =
        digitos.length === 10 || digitos.length === 11
          ? `55${digitos}`
          : (digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")
            ? digitos
            : null;
      if (!comPais) {
        return {
          ok: false,
          error: "A chave de celular precisa ter DDD e número. Exemplo: (11) 99999-9999.",
        };
      }
      normalizada = `+${comPais}`;
      break;
    }
    case "email": {
      if (/\s/.test(chave) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave)) {
        return {
          ok: false,
          error: "A chave de e-mail precisa ser um endereço válido. Exemplo: nome@exemplo.com.",
        };
      }
      normalizada = chave;
      break;
    }
    case "aleatoria": {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chave)) {
        return {
          ok: false,
          error:
            "A chave aleatória precisa ser o código de 32 caracteres com hífens que o banco gera. Exemplo: 123e4567-e89b-12d3-a456-426614174000.",
        };
      }
      normalizada = chave.toLowerCase();
      break;
    }
    default: {
      // Tipo não informado: dá para conferir só o que vale para qualquer chave.
      if (/\s/.test(chave)) {
        return { ok: false, error: "A chave Pix não pode ter espaços." };
      }
      normalizada = chave;
    }
  }

  if (encoder.encode(normalizada).length > MAX_BYTES_CHAVE) {
    return { ok: false, error: "A chave Pix é comprida demais para o padrão do Pix." };
  }
  return { ok: true, key: normalizada };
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
