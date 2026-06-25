import type { Metadata, Viewport } from "next";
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
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-256.png", sizes: "256x256", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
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

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className="scroll-smooth dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='light'){document.documentElement.classList.remove('dark')}else{document.documentElement.classList.add('dark')}}catch(e){document.documentElement.classList.add('dark')}})();`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

