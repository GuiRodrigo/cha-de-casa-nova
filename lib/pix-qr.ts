import "server-only";
import QRCode from "qrcode";

/** SVG embutido: nada de imagem externa, o convidado pode estar sem rede boa. */
export async function renderPixQrSvg(payload: string): Promise<string | null> {
  try {
    return await QRCode.toString(payload, {
      type: "svg",
      margin: 1,
      width: 200,
      errorCorrectionLevel: "M",
      color: { dark: "#20222a", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}
