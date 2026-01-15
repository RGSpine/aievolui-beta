import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI.Evolui - Evoluções Clínicas Inteligentes",
  description: "Sistema inteligente para criação de evoluções clínicas. Grave o áudio e receba o prontuário pronto em segundos.",
  openGraph: {
    title: "AI.Evolui - Evoluções Clínicas Inteligentes",
    description: "Sistema inteligente para criação de evoluções clínicas. Grave o áudio e receba o prontuário pronto em segundos.",
    siteName: "AI.Evolui",
    locale: "pt_BR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

