"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "./supabase";
import {
  Siswa,
  Penugasan,
  LogAsistensi,
  Kehadiran,
  TahunPelajaran,
  PlottingMengajar,
} from "./types";

type Props = {
  daftarSiswa: Siswa[];
  daftarTugas: Penugasan[];
  dataAsistensi: LogAsistensi[];
  dataKehadiran: Kehadiran[];
  onAjukan: (pengajuanBaru: LogAsistensi) => void;
};

export default function DeviceSiswa({
  daftarSiswa,
  daftarTugas,
  dataAsistensi,
  dataKehadiran,
  onAjukan,
}: Props) {
  const [nisnInput, setNisnInput] = useState("");
  const [siswaAktifId, setSiswaAktifId] = useState<number | null>(null);
  const [errorLogin, setErrorLogin] = useState("");
  const [tugasDipilih, setTugasDipilih] = useState<number | "">("");

  const [tpAktif, setTpAktif] = useState<TahunPelajaran | null>(null);
  const [kelasAktifSiswa, setKelasAktifSiswa] = useState<string>("");
  const [mapelKelasSiswa, setMapelKelasSiswa] = useState<PlottingMengajar[]>([]);
  const [plottingTerpilih, setPlottingTerpilih] =
    useState<PlottingMengajar | null>(null);

  const siswaAktif = daftarSiswa.find((s) => s.id === siswaAktifId) || null;

    useEffect(() => {
    const muatAkademikSiswa = async () => {
      if (!siswaAktifId) return;
      const targetSiswa = daftarSiswa.find((s) => s.id === siswaAktifId);
      if (!targetSiswa) return;

      const { data: tp } = await supabase
        .from("tahun_pelajaran")
        .select("*")
        .eq("is_active", true)
        .limit(1)
        .single();

      if (!tp) {
        setKelasAktifSiswa(targetSiswa.kelas);
        return;
      }
      setTpAktif(tp);

      const { data: rombel } = await supabase
        .from("rombel_siswa")
        .select("nama_kelas")
        .eq("nisn", targetSiswa.nisn.trim())
        .eq("id_tp", tp.id)
        .limit(1)
        .single();

      const kelasFix = rombel?.nama_kelas || targetSiswa.kelas;
      setKelasAktifSiswa(kelasFix);

            const { data: listPlot } = await supabase
        .from("plotting_mengajar")
        .select("*, data_guru(nama_guru)")
        .eq("id_tp", tp.id)
        .eq("nama_kelas", kelasFix)
        .order("nama_mapel", { ascending: true });

      const daftar = listPlot || [];
      setMapelKelasSiswa(daftar);

      const sesiLive = daftar.find((m) => m.is_sesi_aktif);
      if (sesiLive) {
        setPlottingTerpilih(sesiLive);
      } else {
        setPlottingTerpilih((prev) => {
          if (prev && daftar.some((m) => m.id === prev.id)) {
            return prev; // Pertahankan mapel yang sedang diklik siswa
          }
          return daftar[0] || null;
        });
      }
    };

    muatAkademikSiswa();
  }, [siswaAktifId]);


  const handleLoginNisn = (e: React.FormEvent) => {
    e.preventDefault();
    const bersih = nisnInput.trim();
    if (!bersih) {
      setErrorLogin("Silakan masukkan nomor NISN kamu terlebih dahulu.");
      return;
    }
    const cocok = daftarSiswa.find((s) => s.nisn.trim() === bersih);
    if (!cocok) {
      setErrorLogin(
        "NISN tidak ditemukan. Periksa kembali angka NISN kamu atau hubungi Guru."
      );
      return;
    }
    setSiswaAktifId(cocok.id);
    setErrorLogin("");
    setNisnInput("");
  };

  const handleLogoutSiswa = () => {
    setSiswaAktifId(null);
    setTugasDipilih("");
    setErrorLogin("");
    setPlottingTerpilih(null);
    setMapelKelasSiswa([]);
  };

  if (!siswaAktif) {
    return (
      <div className="max-w-md mx-auto mt-4 sm:mt-8">
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto font-bold text-xl">
              🎓
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Login Siswa
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Masukkan <strong>NISN</strong> kamu untuk melihat Kartu Kontrol dan
              mengajukan asistensi tugas.
            </p>
          </div>
          <form onSubmit={handleLoginNisn} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nomor Induk Siswa Nasional (NISN)
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Contoh: 0081234567"
                value={nisnInput}
                onChange={(e) => {
                  setNisnInput(e.target.value);
                  if (errorLogin) setErrorLogin("");
                }}
                className="w-full border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 rounded-xl px-4 py-3 text-base font-medium text-slate-900 outline-none transition"
                required
              />
            </div>
            {errorLogin && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm p-3 rounded-lg font-medium">
                {errorLogin}
              </div>
            )}
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl text-sm sm:text-base shadow-sm transition"
            >
              Masuk ke Kartu Kontrol
            </button>
          </form>
        </div>
      </div>
    );
  }

      const riwayatSiswaAktif = dataAsistensi.filter(
    (d) =>
      d.siswaId === siswaAktif.id &&
      (plottingTerpilih ? d.idPlotting === plottingTerpilih.id : true)
  );
  const absenSiswa = dataKehadiran.filter(
    (k) =>
      k.siswaId === siswaAktif.id &&
      (plottingTerpilih ? k.idPlotting === plottingTerpilih.id : true)
  );
  const jmlHadir = absenSiswa.filter((k) => k.status === "Hadir").length;
  const jmlSakit = absenSiswa.filter((k) => k.status === "Sakit").length;
  const jmlIzin = absenSiswa.filter((k) => k.status === "Izin").length;
  const jmlAlpa = absenSiswa.filter((k) => k.status === "Alpa").length;

  const tugasSesuaiMapelSiswa = daftarTugas.filter((t) =>
    plottingTerpilih ? t.idPlotting === plottingTerpilih.id : true
  );

  const tugasTuntas = riwayatSiswaAktif.filter((d) => d.status === "Tuntas");
  const nilaiAkhirAngka =
    tugasTuntas.length > 0
      ? Math.round(
          tugasTuntas.reduce((acc, c) => acc + Number(c.nilaiAngka || 0), 0) /
            tugasTuntas.length
        )
      : "-";

  const nomorTuntasSiswa = tugasTuntas.map((d) => d.tugasKe);
  const pilihanTugasTersedia = tugasSesuaiMapelSiswa.filter(
    (t) => !nomorTuntasSiswa.includes(t.nomorTugas)
  );
  const nomorTerpilihFinal =
    tugasDipilih !== "" &&
    pilihanTugasTersedia.some((t) => t.nomorTugas === tugasDipilih)
      ? tugasDipilih
      : pilihanTugasTersedia[0]?.nomorTugas || "";
  const materiOtomatis =
    pilihanTugasTersedia.find((t) => t.nomorTugas === nomorTerpilihFinal)
      ?.materi || "";
  const sedangMenungguRespon = riwayatSiswaAktif.some(
    (d) =>
      d.tugasKe === Number(nomorTerpilihFinal) &&
      d.responGuru === "Menunggu Respon"
  );

  const sesiLiveAktif = mapelKelasSiswa.find((m) => m.is_sesi_aktif);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomorTerpilihFinal || !siswaAktif || sedangMenungguRespon) return;
    onAjukan({
      id: Date.now(),
      siswaId: siswaAktif.id,
      namaSiswa: siswaAktif.nama,
      kelas: kelasAktifSiswa || siswaAktif.kelas,
      tugasKe: Number(nomorTerpilihFinal),
      materi: materiOtomatis,
      tglPengajuan: new Date().toISOString().split("T")[0],
      tglPeriksa: "-",
      responGuru: "Menunggu Respon",
      status: "-",
      nilaiHuruf: "-",
      nilaiAngka: "-",
      catatanGuru: "-",
      idPlotting: plottingTerpilih?.id || null,
    });
    alert("Pengajuan asistensi berhasil dikirim!");
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="text-sm text-blue-900">
            <div className="font-bold text-base">{siswaAktif.nama}</div>
            <div className="text-xs text-blue-700 mt-0.5">
              NISN: <strong>{siswaAktif.nisn}</strong> • Kelas:{" "}
              <strong>{kelasAktifSiswa || siswaAktif.kelas}</strong>
              {tpAktif && (
                <>
                  {" "}
                  • TP: <strong>{tpAktif.nama_tp}</strong>
                </>
              )}
            </div>
          </div>
          <button
            onClick={handleLogoutSiswa}
            className="w-full sm:w-auto bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 px-4 py-2 rounded-lg text-xs font-semibold transition"
          >
            Keluar / Ganti NISN
          </button>
        </div>

                {/* IDENTITAS MATA PELAJARAN (OTOMATIS SESUAI KELAS / SESI LIVE) */}
        {mapelKelasSiswa.length > 0 && (
          <div className="pt-2 border-t border-blue-200/70">
            {sesiLiveAktif ? (
              <div className="bg-emerald-600 text-white px-3 py-2 rounded-lg text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span>
                  Mapel Aktif:{" "}
                  <strong className="uppercase">{sesiLiveAktif.nama_mapel}</strong>
                  {sesiLiveAktif.data_guru?.nama_guru && (
                    <span className="ml-1.5 opacity-90">
                      ({sesiLiveAktif.data_guru.nama_guru})
                    </span>
                  )}
                </span>
                <span className="bg-white/20 px-2 py-0.5 rounded-full font-bold text-[10px] self-start sm:self-auto">
                  ● SESI LIVE
                </span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-blue-800 block">
                  Pilih Mata Pelajaran Kelas {kelasAktifSiswa}:
                </span>
                <div className="flex flex-wrap gap-2">
                  {mapelKelasSiswa.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPlottingTerpilih(m)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition text-left ${
                        plottingTerpilih?.id === m.id
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white text-blue-800 border-blue-200 hover:bg-blue-100"
                      }`}
                    >
                      <div>{m.nama_mapel}</div>
                      {m.data_guru?.nama_guru && (
                        <div
                          className={`text-[10px] font-normal ${
                            plottingTerpilih?.id === m.id
                              ? "text-blue-100"
                              : "text-slate-500"
                          }`}
                        >
                          Guru: {m.data_guru.nama_guru}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-500">
          <p className="text-xs text-slate-500 font-semibold uppercase">
            Rekap Kehadiran
          </p>
          <div className="grid grid-cols-4 gap-2 mt-2 text-center">
            <div className="bg-emerald-50 rounded-lg p-1.5">
              <div className="text-[11px] text-emerald-700">Hadir</div>
              <div className="font-bold text-sm text-emerald-800">{jmlHadir}</div>
            </div>
            <div className="bg-amber-50 rounded-lg p-1.5">
              <div className="text-[11px] text-amber-700">Sakit</div>
              <div className="font-bold text-sm text-amber-800">{jmlSakit}</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-1.5">
              <div className="text-[11px] text-blue-700">Izin</div>
              <div className="font-bold text-sm text-blue-800">{jmlIzin}</div>
            </div>
            <div className="bg-rose-50 rounded-lg p-1.5">
              <div className="text-[11px] text-rose-700">Alpa</div>
              <div className="font-bold text-sm text-rose-800">{jmlAlpa}</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-emerald-500 flex flex-col justify-center">
          <p className="text-xs text-slate-500 font-semibold uppercase">
            Nilai Akhir (Sementara)
          </p>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-bold text-emerald-700">
              {nilaiAkhirAngka}
            </span>
            <span className="text-xs text-slate-600">
              ({tugasTuntas.length} dari {daftarTugas.length} Tugas Tuntas)
            </span>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white p-4 sm:p-5 rounded-xl shadow-sm space-y-4"
      >
        <h2 className="font-semibold text-base sm:text-lg border-b pb-2">
          + Ajukan Asistensi Tugas
        </h2>
        {pilihanTugasTersedia.length === 0 ? (
          <p className="text-sm text-emerald-700 bg-emerald-50 p-3 rounded-lg font-medium">
            Selamat! Seluruh tugas yang diberikan guru sudah berstatus Tuntas.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tugas Ke-
                </label>
                <select
                  value={nomorTerpilihFinal}
                  onChange={(e) => setTugasDipilih(Number(e.target.value))}
                  className="w-full border rounded-lg p-2.5 text-sm bg-white font-medium"
                  required
                >
                  {pilihanTugasTersedia.map((t) => (
                    <option key={t.nomorTugas} value={t.nomorTugas}>
                      Tugas {t.nomorTugas}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Judul Materi (Otomatis dari Guru)
                </label>
                <input
                  type="text"
                  value={materiOtomatis}
                  readOnly
                  disabled
                  className="w-full border rounded-lg p-2.5 text-sm bg-slate-100 text-slate-700 cursor-not-allowed font-medium"
                />
              </div>
            </div>
            {sedangMenungguRespon ? (
              <div className="bg-amber-50 border border-amber-300 text-amber-800 px-4 py-3 rounded-lg text-sm font-medium text-center sm:text-left">
                ⏳ Pengajuan belum ada respon dari Guru
              </div>
            ) : (
              <button
                type="submit"
                className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm"
              >
                Kirim Pengajuan
              </button>
            )}
          </>
        )}
      </form>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b font-semibold text-base">
          Riwayat Kartu Kontrol Saya
        </div>

        <div className="block md:hidden divide-y divide-slate-100">
          {riwayatSiswaAktif.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">
              Belum ada riwayat pengajuan tugas.
            </p>
          ) : (
            riwayatSiswaAktif.map((item) => (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="inline-block bg-blue-100 text-blue-800 text-xs font-bold px-2 py-0.5 rounded">
                      Tugas {item.tugasKe}
                    </span>
                    <h3 className="font-semibold text-slate-900 text-sm mt-1">
                      {item.materi}
                    </h3>
                  </div>
                  {item.status === "Tuntas" && (
                    <div className="text-right shrink-0">
                      <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
                        Tuntas
                      </span>
                      <div className="text-sm font-bold text-emerald-700 mt-1">
                        Nilai: {item.nilaiAngka} ({item.nilaiHuruf})
                      </div>
                    </div>
                  )}
                  {item.status === "Belum Tuntas" && (
                    <span className="shrink-0 bg-rose-100 text-rose-800 text-xs font-bold px-2.5 py-1 rounded-full">
                      Belum Tuntas
                    </span>
                  )}
                  {item.status === "-" && (
                    <span className="shrink-0 bg-amber-100 text-amber-800 text-xs font-medium px-2.5 py-1 rounded-full">
                      Menunggu
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Diajukan: {item.tglPengajuan}</span>
                  <span>Diperiksa: {item.tglPeriksa}</span>
                </div>
                {item.catatanGuru && item.catatanGuru !== "-" && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">
                      Catatan Guru:{" "}
                    </span>
                    {item.catatanGuru}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 border-b">
              <tr>
                <th className="p-3">No</th>
                <th className="p-3">Tgl Pengajuan</th>
                <th className="p-3">Tugas Ke</th>
                <th className="p-3">Materi Tugas</th>
                <th className="p-3">Tgl Periksa</th>
                <th className="p-3">Respon Guru</th>
                <th className="p-3">Status</th>
                <th className="p-3">Nilai</th>
                <th className="p-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {riwayatSiswaAktif.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-500">
                    Belum ada riwayat pengajuan tugas.
                  </td>
                </tr>
              ) : (
                riwayatSiswaAktif.map((item, index) => (
                  <tr key={item.id}>
                    <td className="p-3">{index + 1}</td>
                    <td className="p-3 text-slate-500">{item.tglPengajuan}</td>
                    <td className="p-3 font-medium">Tugas {item.tugasKe}</td>
                    <td className="p-3">{item.materi}</td>
                    <td className="p-3 text-slate-500">{item.tglPeriksa}</td>
                    <td className="p-3">{item.responGuru}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          item.status === "Tuntas"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "Belum Tuntas"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="p-3 font-semibold">
                      {item.nilaiAngka !== "-"
                        ? `${item.nilaiAngka} (${item.nilaiHuruf})`
                        : "-"}
                    </td>
                    <td className="p-3 text-slate-600">{item.catatanGuru}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
