"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabase";
import { Siswa, Penugasan, LogAsistensi, Kehadiran, DataGuru } from "../types";
import DeviceGuru from "../DeviceGuru";

export default function HalamanGuru() {
  const [guruAktif, setGuruAktif] = useState<DataGuru | null>(null);
  const [kodeGuruInput, setKodeGuruInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [errorPin, setErrorPin] = useState("");
  const [sedangCekLogin, setSedangCekLogin] = useState(false);
  const [loading, setLoading] = useState(true);

  const [daftarSiswa, setDaftarSiswa] = useState<Siswa[]>([]);
  const [daftarTugas, setDaftarTugas] = useState<Penugasan[]>([]);
  const [dataAsistensi, setDataAsistensi] = useState<LogAsistensi[]>([]);
  const [dataKehadiran, setDataKehadiran] = useState<Kehadiran[]>([]);

  const ambilData = useCallback(async (tampilkanLoading = false) => {
    if (tampilkanLoading) setLoading(true);
    const [resSiswa, resTugas, resAsistensi, resKehadiran] = await Promise.all([
      supabase.from("siswa").select("*").order("nama", { ascending: true }),
      supabase
        .from("penugasan")
        .select("*")
        .order("nomor_tugas", { ascending: true }),
      supabase
        .from("log_asistensi")
        .select("*")
        .order("id", { ascending: false }),
      supabase.from("kehadiran").select("*"),
    ]);

    if (resSiswa.data) setDaftarSiswa(resSiswa.data);

        if (resTugas.data) {
      setDaftarTugas(
        resTugas.data.map((t) => ({
          id: t.id,
          nomorTugas: t.nomor_tugas,
          materi: t.materi,
          idPlotting: t.id_plotting || null,
        }))
      );
    }


        if (resAsistensi.data) {
      setDataAsistensi(
        resAsistensi.data.map((a) => ({
          id: a.id,
          siswaId: a.siswa_id,
          namaSiswa: a.nama_siswa,
          kelas: a.kelas,
          tugasKe: a.tugas_ke,
          materi: a.materi,
          tglPengajuan: a.tgl_pengajuan,
          tglPeriksa: a.tgl_periksa || "-",
          responGuru: a.respon_guru || "Menunggu Respon",
          status: a.status || "-",
          nilaiHuruf: a.nilai_huruf || "-",
          nilaiAngka: a.nilai_angka ?? "-",
          catatanGuru: a.catatan_guru || "-",
          idPlotting: a.id_plotting || null,
          pemeriksaNama: a.pemeriksa_nama || "-",
          waktuRespon: a.waktu_respon || "-",
        }))
      );
    }

    if (resKehadiran.data) {
      setDataKehadiran(
        resKehadiran.data.map((k) => ({
          id: k.id,
          siswaId: k.siswa_id,
          tanggal: k.tanggal,
          status: k.status,
          idPlotting: k.id_plotting || null,
        }))
      );
    }
    if (tampilkanLoading) setLoading(false);
  }, []);

  useEffect(() => {
    ambilData(true);

    const channel = supabase
      .channel("realtime-guru")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "log_asistensi" },
        () => ambilData(false)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kehadiran" },
        () => ambilData(false)
      )
      .subscribe();

    const interval = setInterval(() => ambilData(false), 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [ambilData]);

    const handleSimpanValidasi = async (
    id: number,
    status: "Belum Tuntas" | "Tuntas",
    nilaiHuruf: string,
    nilaiAngka: number,
    catatan: string
  ) => {
    const tglHariIni = new Date().toISOString().split("T")[0];
    const nilaiHurufFinal = status === "Tuntas" ? nilaiHuruf : "-";
    const nilaiAngkaFinal = status === "Tuntas" ? nilaiAngka : "-";
    const catatanFinal = catatan || "-";

        const { error } = await supabase
      .from("log_asistensi")
      .update({
        tgl_periksa: tglHariIni,
        respon_guru: "Sudah Direspon",
        status,
        nilai_huruf: nilaiHurufFinal,
        nilai_angka: String(nilaiAngkaFinal),
        catatan_guru: catatanFinal,
        pemeriksa_nama: guruAktif?.nama_guru || "Guru",
        waktu_respon: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      alert("Gagal menyimpan validasi nilai: " + error.message);
      return;
    }

    await ambilData(false);
  };

  const handleLoginGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    const kodeBersih = kodeGuruInput.trim().toLowerCase();
    const pinBersih = pinInput.trim();
    if (!kodeBersih || !pinBersih) return;

    setSedangCekLogin(true);
    const { data, error } = await supabase
      .from("data_guru")
      .select("*")
      .eq("kode_guru", kodeBersih)
      .eq("pin", pinBersih)
      .single();

    setSedangCekLogin(false);

    if (error || !data) {
      setErrorPin("Kode Guru atau PIN salah! Periksa kembali akun Anda.");
      return;
    }

    setGuruAktif(data);
    setErrorPin("");
    setPinInput("");
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-800">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm mb-4 sm:mb-6 flex flex-col sm:flex-row justify-between items-center gap-3 text-center sm:text-left">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              PANEL KONTROL GURU
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {guruAktif ? (
                <>
                  Guru Aktif:{" "}
                  <strong className="text-slate-800">{guruAktif.nama_guru}</strong>{" "}
                  ({guruAktif.kode_guru}) •{" "}
                </>
              ) : (
                <>Sistem Kontrol Asistensi Siswa & Guru • </>
              )}
              <span className="text-emerald-600 font-semibold">● Live Sync</span>
            </p>
          </div>

          {guruAktif && (
            <button
              onClick={() => setGuruAktif(null)}
              className="w-full sm:w-auto bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-4 py-2 rounded-lg text-xs font-semibold transition"
            >
              Keluar / Kunci Panel
            </button>
          )}
        </div>

        {!guruAktif ? (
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
                  Masukkan <strong>Kode Guru</strong> dan <strong>PIN</strong> Anda
                  untuk membuka panel penilaian.
                </p>
              </div>

              <form onSubmit={handleLoginGuru} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kode / Username Guru
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: akbar"
                    value={kodeGuruInput}
                    onChange={(e) => {
                      setKodeGuruInput(e.target.value);
                      if (errorPin) setErrorPin("");
                    }}
                    className="w-full border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-xl px-4 py-3 text-base font-medium text-slate-900 outline-none transition"
                    required
                  />
                </div>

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

                <button
                  type="submit"
                  disabled={sedangCekLogin}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl text-sm shadow-sm transition disabled:opacity-50"
                >
                  {sedangCekLogin ? "Memeriksa Akun..." : "Masuk Panel Guru"}
                </button>
              </form>
            </div>
          </div>
        ) : loading ? (
          <div className="bg-white p-8 rounded-xl shadow-sm text-center text-sm text-slate-500">
            Memuat data dari server...
          </div>
        ) : (
          <DeviceGuru
            guruAktif={guruAktif}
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
