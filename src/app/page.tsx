"use client";

import React, { useState } from "react";
import { Siswa, Penugasan, LogAsistensi, Kehadiran } from "./types";
import DeviceSiswa from "./DeviceSiswa";

export default function HalamanSiswa() {
  const [daftarSiswa] = useState<Siswa[]>([
    { id: 1, nisn: "0081234567", nama: "Ahmad Fauzan", kelas: "XII TKJ 1" },
    { id: 2, nisn: "0087654321", nama: "Siti Nurhaliza", kelas: "XII TKJ 1" },
    { id: 3, nisn: "0081122334", nama: "Budi Santoso", kelas: "XII TKJ 2" },
  ]);

  const [daftarTugas] = useState<Penugasan[]>([
    { nomorTugas: 1, materi: "Instalasi & Konfigurasi Server" },
    { nomorTugas: 2, materi: "Routing Dinamis & Firewall" },
    { nomorTugas: 3, materi: "Konfigurasi VLAN & Trunking" },
  ]);

  const [dataAsistensi, setDataAsistensi] = useState<LogAsistensi[]>([
    {
      id: 101,
      siswaId: 1,
      namaSiswa: "Ahmad Fauzan",
      kelas: "XII TKJ 1",
      tugasKe: 1,
      materi: "Instalasi & Konfigurasi Server",
      tglPengajuan: "2026-12-01",
      tglPeriksa: "2026-12-01",
      responGuru: "Sudah Direspon",
      status: "Tuntas",
      nilaiHuruf: "A",
      nilaiAngka: 90,
      catatanGuru: "Sudah sesuai standar, lanjut tugas 2.",
    },
    {
      id: 102,
      siswaId: 1,
      namaSiswa: "Ahmad Fauzan",
      kelas: "XII TKJ 1",
      tugasKe: 2,
      materi: "Routing Dinamis & Firewall",
      tglPengajuan: "2026-12-03",
      tglPeriksa: "-",
      responGuru: "Menunggu Respon",
      status: "-",
      nilaiHuruf: "-",
      nilaiAngka: "-",
      catatanGuru: "-",
    },
  ]);

  const [dataKehadiran] = useState<Kehadiran[]>([
    { id: 1, siswaId: 1, tanggal: "2026-12-01", status: "Hadir" },
    { id: 2, siswaId: 1, tanggal: "2026-12-03", status: "Hadir" },
  ]);

  const handleAjukan = (pengajuanBaru: LogAsistensi) => {
    setDataAsistensi([...dataAsistensi, pengajuanBaru]);
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-800">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm mb-4 sm:mb-6 text-center sm:text-left">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">
            KARTU KONTROL SISWA
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Sistem Kontrol Asistensi Tugas & Kehadiran
          </p>
        </div>

        <DeviceSiswa
          daftarSiswa={daftarSiswa}
          daftarTugas={daftarTugas}
          dataAsistensi={dataAsistensi}
          dataKehadiran={dataKehadiran}
          onAjukan={handleAjukan}
        />
      </div>
    </div>
  );
}
