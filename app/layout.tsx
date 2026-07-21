import type { Metadata } from "next";
import { Manrope, Nunito_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { getSettings } from "@/lib/guest-data";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const nunitoSans = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito-sans" });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    title: "Chá de Casa Nova",
    description: "Confirme sua presença e escolha um presente.",
    ...(settings?.favicon_url ? { icons: { icon: settings.favicon_url } } : {}),
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={cn(
        "antialiased",
        manrope.variable,
        spaceGrotesk.variable,
        nunitoSans.variable,
        "font-sans"
      )}
    >
      <body className="min-h-dvh bg-white text-ink">
        <div className="flex min-h-dvh flex-col">{children}</div>
      </body>
    </html>
  );
}
