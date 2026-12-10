import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Kartu Kontrol Siswa",
  description: "Aplikasi Kartu Kontrol & Penilaian Siswa",
  applicationName: "Kartu Kontrol Siswa",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kartu Kontrol",
  },
  openGraph: {
    title: "Kartu Kontrol Siswa",
    description: "Aplikasi Kartu Kontrol Asistensi, Kehadiran & Penilaian Siswa",
    siteName: "Kartu Kontrol Siswa",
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
      <body className="antialiased">{children}</body>
    </html>
  );
}
