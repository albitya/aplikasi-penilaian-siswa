"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabase";
import { Siswa, Penugasan, LogAsistensi, Kehadiran, DataGuru } from "../types";
import DeviceGuru from "../DeviceGuru";
import { tambahAntreanOffline } from "../offlineSync";
export default function HalamanGuru() {
  const [guruAktif, setGuruAktif] = useState<DataGuru | null>(null);

  // Otomatis pulihkan sesi login dari simonas_offline_auth saat refresh (F5)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const rawAuth = localStorage.getItem("simonas_offline_auth");
      if (rawAuth) {
        const saved = JSON.parse(rawAuth);
        if (saved?.guruData && !saved?.sudahLogout) {
          setGuruAktif(saved.guruData);
        }
      }
    } catch { }
  }, []);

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

      const cacheDataKey = `simonas_cache_data_${guruAktif.id}`;

      // Jika sedang offline, langsung muat data terakhir dari localStorage
      if (typeof window !== "undefined" && !navigator.onLine) {
        try {
          const tersimpan = localStorage.getItem(cacheDataKey);
          if (tersimpan) {
            const parsed = JSON.parse(tersimpan);
            if (parsed.daftarSiswa) setDaftarSiswa(parsed.daftarSiswa);
            if (parsed.daftarTugas) setDaftarTugas(parsed.daftarTugas);
            if (parsed.dataAsistensi) setDataAsistensi(parsed.dataAsistensi);
            if (parsed.dataKehadiran) setDataKehadiran(parsed.dataKehadiran);
          }
        } catch { }
        if (tampilkanLoading) setLoading(false);
        return;
      }

      if (tampilkanLoading) setLoading(true);

      let querySiswa = supabase
        .from("siswa")
        .select("*")
        .order("nama", { ascending: true })
        .range(0, 4999);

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
          .order("id", { ascending: false })
          .range(0, 4999),
        supabase.from("kehadiran").select("*").range(0, 9999),
      ]);


      const siswaBaru = resSiswa.data || [];
      if (resSiswa.data) setDaftarSiswa(siswaBaru);

      const tugasBaru = (resTugas.data || []).map((t) => ({
        id: t.id,
        nomorTugas: t.nomor_tugas,
        materi: t.materi,
        idPlotting: t.id_plotting || null,
      }));
      if (resTugas.data) setDaftarTugas(tugasBaru);

      const asistensiBaru = (resAsistensi.data || []).map((a) => ({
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
      }));
      if (resAsistensi.data) setDataAsistensi(asistensiBaru);

      const kehadiranBaru = (resKehadiran.data || []).map((k) => ({
        id: k.id,
        siswaId: k.siswa_id,
        tanggal: k.tanggal,
        status: k.status,
        idPlotting: k.id_plotting || null,
      }));
      if (resKehadiran.data) setDataKehadiran(kehadiranBaru);

      // Simpan salinan data terbaru ke localStorage untuk cadangan offline
      if (resSiswa.data && typeof window !== "undefined") {
        try {
          localStorage.setItem(
            cacheDataKey,
            JSON.stringify({
              daftarSiswa: siswaBaru,
              daftarTugas: tugasBaru,
              dataAsistensi: asistensiBaru,
              dataKehadiran: kehadiranBaru,
            })
          );
        } catch { }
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

    // Jika perangkat sedang offline, cek kredensial dari cache login terakhir
    if (typeof window !== "undefined" && !navigator.onLine) {
      try {
        const rawAuth = localStorage.getItem("simonas_offline_auth");
        if (!rawAuth) {
          setErrorPin(
            "Anda sedang offline dan belum pernah login online di perangkat ini sebelumnya."
          );
          return;
        }
        const saved = JSON.parse(rawAuth);
        if (
          saved.kodeSekolah === sekolahBersih &&
          saved.kodeGuru === kodeBersih &&
          saved.pin === pinBersih &&
          saved.guruData
        ) {
          setGuruAktif(saved.guruData);
          localStorage.setItem(
            "simonas_offline_auth",
            JSON.stringify({ ...saved, sudahLogout: false })
          );
          setErrorPin("");
          setPinInput("");
          return;

        } else {
          setErrorPin(
            "Mode Offline: Kode Sekolah, Username Guru, atau PIN tidak cocok dengan akun terakhir di perangkat ini."
          );
          return;
        }
      } catch {
        setErrorPin("Gagal membaca data login offline.");
        return;
      }
    }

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

    const guruLengkap = {
      ...data,
      data_sekolah: {
        kode_sekolah: sekolahData.kode_sekolah,
        nama_sekolah: sekolahData.nama_sekolah,
      },
    };

    // Simpan kredensial & profil untuk login offline berikutnya
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "simonas_offline_auth",
          JSON.stringify({
            kodeSekolah: sekolahBersih,
            kodeGuru: kodeBersih,
            pin: pinBersih,
            guruData: guruLengkap,
          })
        );
      } catch { }
    }

    setGuruAktif(guruLengkap);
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
  // State untuk modal Ubah PIN
  const [bukaModalPin, setBukaModalPin] = useState(false);
  const [pinBaru, setPinBaru] = useState("");
  const [konfirmasiPinBaru, setKonfirmasiPinBaru] = useState("");
  const [loadingPin, setLoadingPin] = useState(false);

  const handleSimpanPinBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guruAktif?.id) return;

    const bersih = pinBaru.trim();
    if (bersih.length < 4) {
      alert("PIN baru minimal terdiri dari 4 angka/karakter!");
      return;
    }
    if (bersih !== konfirmasiPinBaru.trim()) {
      alert("Konfirmasi PIN tidak cocok! Periksa kembali.");
      return;
    }

    setLoadingPin(true);
    const { error } = await supabase
      .from("data_guru")
      .update({ pin: bersih })
      .eq("id", guruAktif.id);

    if (error) {
      alert("Gagal mengubah PIN Guru: " + error.message);
    } else {
      // Perbarui juga PIN pada cache login offline jika ada
      if (typeof window !== "undefined") {
        try {
          const rawAuth = localStorage.getItem("simonas_offline_auth");
          if (rawAuth) {
            const saved = JSON.parse(rawAuth);
            localStorage.setItem(
              "simonas_offline_auth",
              JSON.stringify({ ...saved, pin: bersih })
            );
          }
        } catch {}
      }

      setPinBaru("");
      setKonfirmasiPinBaru("");
      setBukaModalPin(false);
      alert(`PIN untuk akun ${guruAktif.nama_guru} berhasil diubah!`);
    }
    setLoadingPin(false);
  };

  const handleLogout = () => {
    if (!confirm("Keluar dari sesi guru saat ini?")) return;
    try {
      const rawAuth = localStorage.getItem("simonas_offline_auth");
      if (rawAuth) {
        const saved = JSON.parse(rawAuth);
        localStorage.setItem(
          "simonas_offline_auth",
          JSON.stringify({ ...saved, sudahLogout: true })
        );
      }
    } catch { }
    setGuruAktif(null);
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
          <div className="space-y-3">
                        <div className="flex flex-wrap justify-between items-center gap-3 bg-white px-4 py-3 rounded-xl shadow-sm border border-slate-200">
              {/* Sisi Kiri: Avatar Inisial + Nama + Badge + Kode Guru */}
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 font-bold text-sm flex items-center justify-center shrink-0">
                  {(guruAktif.nama_guru || (guruAktif as { nama?: string }).nama || "G")
                    .charAt(0)
                    .toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">
                      {guruAktif.nama_guru || (guruAktif as { nama?: string }).nama}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {guruAktif.is_admin || (guruAktif as { role?: string }).role === "admin"
                        ? "Administrator"
                        : "Guru Pengampu"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Kode Guru:{" "}
                    <strong className="text-slate-700">
                      {guruAktif.kode_guru}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Sisi Kanan: Tombol Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                            <div className="flex flex-wrap justify-between items-center gap-3 bg-white px-4 py-3 rounded-xl shadow-sm border border-slate-200">
              {/* Sisi Kiri: Avatar Inisial + Nama + Badge + Kode Guru */}
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 font-bold text-sm flex items-center justify-center shrink-0">
                  {(guruAktif.nama_guru || (guruAktif as { nama?: string }).nama || "G")
                    .charAt(0)
                    .toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">
                      {guruAktif.nama_guru || (guruAktif as { nama?: string }).nama}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {guruAktif.is_admin || (guruAktif as { role?: string }).role === "admin"
                        ? "Administrator"
                        : "Guru Pengampu"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Kode Guru:{" "}
                    <strong className="text-slate-700">
                      {guruAktif.kode_guru}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Sisi Kanan: Tombol Ubah PIN & Tombol Logout */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBukaModalPin(true)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  🔑 Ubah PIN
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  Keluar / Ganti Akun
                </button>
              </div>
            </div>

            {/* POP-UP MODAL UBAH PIN */}
            {bukaModalPin && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-base font-bold text-slate-800">
                      Keamanan & Ubah PIN ({guruAktif.nama_guru})
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setBukaModalPin(false);
                        setPinBaru("");
                        setKonfirmasiPinBaru("");
                      }}
                      className="text-slate-400 hover:text-slate-600 text-lg font-bold px-2 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mb-4">
                    PIN ini berlaku khusus untuk akun Anda sendiri dan tidak memengaruhi akun guru lain.
                  </p>

                  <form onSubmit={handleSimpanPinBaru} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        PIN Baru
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        placeholder="Minimal 4 angka..."
                        value={pinBaru}
                        onChange={(e) => setPinBaru(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ulangi PIN Baru
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        placeholder="Ketik ulang PIN baru..."
                        value={konfirmasiPinBaru}
                        onChange={(e) => setKonfirmasiPinBaru(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBukaModalPin(false);
                          setPinBaru("");
                          setKonfirmasiPinBaru("");
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={loadingPin}
                        className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                      >
                        {loadingPin ? "Menyimpan..." : "Simpan PIN Baru"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

                Keluar / Ganti Akun
              </button>
            </div>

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
          </div>
        )}
      </div>
    </div>
  );
}
