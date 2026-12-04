"use client";

import React, { useState, useEffect } from "react";
import { Siswa, Penugasan, LogAsistensi, Kehadiran } from "./types";
import DeviceSiswa from "./DeviceSiswa";
import DeviceGuru from "./DeviceGuru";

const PIN_GURU = "123456";

export default function KartuKontrolAsistensi() {
  const [role, setRole] = useState<"siswa" | "guru">("siswa");
  const [guruTerverifikasi, setGuruTerverifikasi] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [errorPin, setErrorPin] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("guru") === "1") {
      setRole("guru");
    }
  }, []);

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

  const handleCekPinGuru = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === PIN_GURU) {
      setGuruTerverifikasi(true);
      setErrorPin("");
      setPinInput("");
    } else {
      setErrorPin("PIN Guru salah! Silakan coba lagi.");
    }
  };
  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-800">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm mb-4 sm:mb-6 flex flex-col sm:flex-row justify-between items-center gap-3 text-center sm:text-left">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              KARTU KONTROL SISWA
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Sistem Kontrol Asistensi Siswa & Guru
            </p>
          </div>

          {role === "guru" && guruTerverifikasi && (
            <button
              onClick={() => {
                setGuruTerverifikasi(false);
                setRole("siswa");
                window.history.replaceState({}, "", "/");
              }}
              className="w-full sm:w-auto bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-4 py-2 rounded-lg text-xs font-semibold transition"
            >
              Keluar Mode Guru
            </button>
          )}
        </div>

        {role === "siswa" ? (
          <DeviceSiswa
            daftarSiswa={daftarSiswa}
            daftarTugas={daftarTugas}
            dataAsistensi={dataAsistensi}
            dataKehadiran={dataKehadiran}
            onAjukan={handleAjukan}
          />
        ) : !guruTerverifikasi ? (
          <div className="max-w-md mx-auto mt-6">
            <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200 space-y-5">
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto font-bold text-xl">
                  🔐
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                  Login Kontrol Guru
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Masukkan <strong>PIN Guru</strong> untuk membuka panel kontrol
                  penilaian dan kehadiran.
                </p>
              </div>

              <form onSubmit={handleCekPinGuru} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    PIN Akses Guru
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="Masukkan PIN..."
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      if (errorPin) setErrorPin("");
                    }}
                    className="w-full border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-xl px-4 py-3 text-base font-medium text-slate-900 outline-none transition"
                    required
                  />
                </div>

                {errorPin && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm p-3 rounded-lg font-medium">
                    {errorPin}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl text-sm shadow-sm transition"
                  >
                    Masuk Panel Guru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRole("siswa");
                      window.history.replaceState({}, "", "/");
                    }}
                    className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium px-4 py-3 rounded-xl text-sm transition"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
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
