import type { Metadata } from "next";
import { Manrope, Nunito_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const nunitoSans = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito-sans" });

export const metadata: Metadata = {
  title: "Chá de Casa Nova",
  description: "Confirme sua presença e escolha um presente.",
};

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
      <body className="min-h-dvh bg-canvas text-ink">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white shadow-[0_0_60px_rgba(45,45,70,0.12)]">
          {children}
        </div>
      </body>
    </html>
  );
}
