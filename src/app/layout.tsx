import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kartu Kontrol Siswa",
  description: "Sistem Kontrol Asistensi Tugas & Kehadiran",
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
