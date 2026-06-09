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
  metadataBase: new URL("https://www.aievolui.com.br"),
  title: "AI.Evolui - Evoluções Clínicas Inteligentes",
  description: "Sistema inteligente para criação de evoluções clínicas. Grave o áudio e receba o prontuário pronto em segundos.",
  applicationName: "AI.Evolui",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "AI.Evolui",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "AI.Evolui - Evoluções Clínicas Inteligentes",
    description: "Sistema inteligente para criação de evoluções clínicas. Grave o áudio e receba o prontuário pronto em segundos.",
    url: "https://www.aievolui.com.br",
    siteName: "AI.Evolui",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "AI.Evolui - Evoluções Clínicas Inteligentes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI.Evolui - Evoluções Clínicas Inteligentes",
    description: "Sistema inteligente para criação de evoluções clínicas. Grave o áudio e receba o prontuário pronto em segundos.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className="scroll-smooth">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

