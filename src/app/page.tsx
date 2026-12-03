"use client";

import React, { useState } from "react";
import { Siswa, Penugasan, LogAsistensi, Kehadiran } from "./types";
import DeviceSiswa from "./DeviceSiswa";
import DeviceGuru from "./DeviceGuru";

export default function KartuKontrolAsistensi() {
  const [role, setRole] = useState<"siswa" | "guru">("siswa");

  const [daftarSiswa, setDaftarSiswa] = useState<Siswa[]>([
    { id: 1, nisn: "0081234567", nama: "Ahmad Fauzan", kelas: "XII TKJ 1" },
    { id: 2, nisn: "0087654321", nama: "Siti Nurhaliza", kelas: "XII TKJ 1" },
    { id: 3, nisn: "0081122334", nama: "Budi Santoso", kelas: "XII TKJ 2" },
  ]);

  const [daftarTugas, setDaftarTugas] = useState<Penugasan[]>([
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

  const [dataKehadiran, setDataKehadiran] = useState<Kehadiran[]>([
    { id: 1, siswaId: 1, tanggal: "2026-12-01", status: "Hadir" },
    { id: 2, siswaId: 1, tanggal: "2026-12-03", status: "Hadir" },
  ]);

  const handleAjukan = (pengajuanBaru: LogAsistensi) => {
    setDataAsistensi([...dataAsistensi, pengajuanBaru]);
  };

  const handleSimpanValidasi = (
    id: number,
    status: "Belum Tuntas" | "Tuntas",
    nilaiHuruf: string,
    nilaiAngka: number,
    catatan: string
  ) => {
    const tglHariIni = new Date().toISOString().split("T")[0];
    setDataAsistensi(
      dataAsistensi.map((item) =>
        item.id === id
          ? {
              ...item,
              tglPeriksa: tglHariIni,
              responGuru: "Sudah Direspon",
              status,
              nilaiHuruf: status === "Tuntas" ? nilaiHuruf : "-",
              nilaiAngka: status === "Tuntas" ? nilaiAngka : "-",
              catatanGuru: catatan || "-",
            }
          : item
      )
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-800">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white p-5 rounded-xl shadow-sm mb-6 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              KARTU KONTROL SISWA
            </h1>
            <p className="text-sm text-slate-500">
              Sistem Kontrol Asistensi Siswa & Guru
            </p>
          </div>

          <div className="flex bg-slate-200 p-1 rounded-lg">
            <button
              onClick={() => setRole("siswa")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition ${
                role === "siswa"
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-700 hover:bg-slate-300"
              }`}
            >
              Device Siswa
            </button>
            <button
              onClick={() => setRole("guru")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition ${
                role === "guru"
                  ? "bg-emerald-600 text-white shadow"
                  : "text-slate-700 hover:bg-slate-300"
              }`}
            >
              Device Guru (Kontrol)
            </button>
          </div>
        </div>

        {role === "siswa" ? (
          <DeviceSiswa
            daftarSiswa={daftarSiswa}
            daftarTugas={daftarTugas}
            dataAsistensi={dataAsistensi}
            dataKehadiran={dataKehadiran}
            onAjukan={handleAjukan}
          />
        ) : (
          <DeviceGuru
            daftarSiswa={daftarSiswa}
            setDaftarSiswa={setDaftarSiswa}
            daftarTugas={daftarTugas}
            setDaftarTugas={setDaftarTugas}
            dataAsistensi={dataAsistensi}
            dataKehadiran={dataKehadiran}
            setDataKehadiran={setDataKehadiran}
            onSimpanValidasi={handleSimpanValidasi}
          />
        )}
      </div>
    </div>
  );
}
