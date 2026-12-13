"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabase";
import { Siswa, Penugasan, LogAsistensi, Kehadiran, DataGuru } from "../types";
import DeviceGuru from "../DeviceGuru";
import { tambahAntreanOffline } from "../offlineSync";
export default function HalamanGuru() {
  const [guruAktif, setGuruAktif] = useState<DataGuru | null>(null);
  const [kodeSekolahInput, setKodeSekolahInput] = useState("");
  const [kodeGuruInput, setKodeGuruInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [errorPin, setErrorPin] = useState("");
  const [sedangCekLogin, setSedangCekLogin] = useState(false);
  const [loading, setLoading] = useState(true);

  const [daftarSiswa, setDaftarSiswa] = useState<Siswa[]>([]);
  const [daftarTugas, setDaftarTugas] = useState<Penugasan[]>([]);
  const [dataAsistensi, setDataAsistensi] = useState<LogAsistensi[]>([]);
  const [dataKehadiran, setDataKehadiran] = useState<Kehadiran[]>([]);

  const ambilData = useCallback(
    async (tampilkanLoading = false) => {
      if (!guruAktif) {
        if (tampilkanLoading) setLoading(false);
        return;
      }

      if (tampilkanLoading) setLoading(true);

      let querySiswa = supabase
        .from("siswa")
        .select("*")
        .order("nama", { ascending: true });

      if (guruAktif.sekolah_id) {
        querySiswa = querySiswa.eq("sekolah_id", guruAktif.sekolah_id);
      }

      const [resSiswa, resTugas, resAsistensi, resKehadiran] = await Promise.all([
        querySiswa,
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
    },
    [guruAktif]
  );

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

  const handleLoginGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    const sekolahBersih = kodeSekolahInput.trim().toLowerCase();
    const kodeBersih = kodeGuruInput.trim().toLowerCase();
    const pinBersih = pinInput.trim();
    if (!sekolahBersih || !kodeBersih || !pinBersih) return;

    setSedangCekLogin(true);

       const { data: sekolahData, error: errSekolah } = await supabase
      .from("data_sekolah")
      .select("id, kode_sekolah, nama_sekolah, is_active")
      .ilike("kode_sekolah", sekolahBersih)
      .maybeSingle();

    if (errSekolah) {
      setSedangCekLogin(false);
      setErrorPin(`Gagal terhubung ke database: ${errSekolah.message}`);
      return;
    }

    if (!sekolahData) {
      setSedangCekLogin(false);
      setErrorPin("Kode Sekolah tidak ditemukan! Periksa kembali.");
      return;
    }

        const { data, error } = await supabase
      .from("data_guru")
      .select("*")
      .eq("sekolah_id", sekolahData.id)
      .ilike("kode_guru", kodeBersih)
      .eq("pin", pinBersih)
      .maybeSingle();

    setSedangCekLogin(false);

    if (error) {
      setErrorPin(`Terjadi kesalahan sistem: ${error.message}`);
      return;
    }

    if (!data) {
      setErrorPin("Kode Guru atau PIN salah untuk sekolah ini!");
      return;
    }

    setGuruAktif({
      ...data,
      data_sekolah: {
        kode_sekolah: sekolahData.kode_sekolah,
        nama_sekolah: sekolahData.nama_sekolah,
      },
    });
    setErrorPin("");
    setPinInput("");
  };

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

  const payloadUpdate = {
    tgl_periksa: tglHariIni,
    respon_guru: "Sudah Direspon",
    status,
    nilai_huruf: nilaiHurufFinal,
    nilai_angka: String(nilaiAngkaFinal),
    catatan_guru: catatanFinal,
    pemeriksa_nama: guruAktif?.nama_guru || "Guru",
    waktu_respon: new Date().toISOString(),
  };

  // Perbarui tampilan di layar seketika (optimistic update)
  setDataAsistensi((prev) =>
    prev.map((item) =>
      item.id === id
        ? {
            ...item,
            tglPeriksa: tglHariIni,
            responGuru: "Sudah Direspon",
            status,
            nilaiHuruf: nilaiHurufFinal,
            nilaiAngka: nilaiAngkaFinal,
            catatanGuru: catatanFinal,
          }
        : item
    )
  );

  if (!navigator.onLine) {
    tambahAntreanOffline({
      tabel: "log_asistensi",
      aksi: "update",
      payload: payloadUpdate,
      kondisi: { id },
    });
    return;
  }

  const { error } = await supabase
    .from("log_asistensi")
    .update(payloadUpdate)
    .eq("id", id);

  if (error) {
    tambahAntreanOffline({
      tabel: "log_asistensi",
      aksi: "update",
      payload: payloadUpdate,
      kondisi: { id },
    });
    return;
  }

  await ambilData(false);
};


    return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        {!guruAktif ? (
          <div className="min-h-[80vh] flex items-center justify-center">
            <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-md border border-slate-200 w-full max-w-md">
              <div className="mb-6 text-center">
                <h1 className="text-xl font-bold text-slate-900">
                  G U R U - S i M o n A S 
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Login Guru Sistem Monitoring dan Asesmen Siswa
                </p>
              </div>

              <form onSubmit={handleLoginGuru} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kode Sekolah
                  </label>
                  <input
                    type="text"
                    placeholder="kode sekolah"
                    value={kodeSekolahInput}
                    onChange={(e) => {
                      setKodeSekolahInput(e.target.value);
                      if (errorPin) setErrorPin("");
                    }}
                    className="w-full border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-xl px-4 py-3 text-base font-medium text-slate-900 outline-none transition"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kode / Username Guru
                  </label>
                  <input
                    type="text"
                    placeholder="username"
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

{/* Tambahkan teks pembuat aplikasi di sini */}
        <p className="text-center text-xs text-slate-400 mt-4">
          Created by: Albitya Technology
        </p>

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
