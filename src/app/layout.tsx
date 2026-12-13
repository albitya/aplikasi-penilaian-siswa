import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "SiMonAS - Sistem Monitoring dan Asesmen Siswa",
  description: "Sistem Monitoring dan Asesmen Siswa",
  applicationName: "SiMonAS",
  icons: {
    icon: "/simonas-logo-192.png",
    apple: "/simonas-logo-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SiMonAS",
  },
  openGraph: {
    title: "SiMonAS - Sistem Monitoring dan Asesmen Siswa",
    description: "Sistem Monitoring dan Asesmen Siswa",
    siteName: "SiMonAS",
    type: "website",
  },
};


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
