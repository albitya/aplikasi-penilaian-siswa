"use client";

import React, { useState } from "react";
import {
  Siswa,
  Penugasan,
  LogAsistensi,
  Kehadiran,
  hitungNilaiHurufAkhir,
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
  const [siswaAktifId, setSiswaAktifId] = useState<number>(
    daftarSiswa[0]?.id || 1
  );
  const [tugasDipilih, setTugasDipilih] = useState<number | "">("");

  const siswaAktif =
    daftarSiswa.find((s) => s.id === siswaAktifId) || daftarSiswa[0];
  const riwayatSiswaAktif = dataAsistensi.filter(
    (d) => d.siswaId === siswaAktif?.id
  );

  // Hitung Kehadiran & Nilai Akhir Siswa Aktif
  const absenSiswa = dataKehadiran.filter((k) => k.siswaId === siswaAktif?.id);
  const jmlHadir = absenSiswa.filter((k) => k.status === "Hadir").length;
  const jmlSakit = absenSiswa.filter((k) => k.status === "Sakit").length;
  const jmlIzin = absenSiswa.filter((k) => k.status === "Izin").length;
  const jmlAlpa = absenSiswa.filter((k) => k.status === "Alpa").length;

  const tugasTuntas = riwayatSiswaAktif.filter((d) => d.status === "Tuntas");
    const nilaiAkhirAngka =
    tugasTuntas.length > 0
      ? Math.round(
          tugasTuntas.reduce((acc, c) => acc + Number(c.nilaiAngka || 0), 0) /
            tugasTuntas.length
        )
      : "-";

  const nomorTuntasSiswa = tugasTuntas.map((d) => d.tugasKe);
  const pilihanTugasTersedia = daftarTugas.filter(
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomorTerpilihFinal || !siswaAktif || sedangMenungguRespon) return;

    onAjukan({
      id: Date.now(),
      siswaId: siswaAktif.id,
      namaSiswa: siswaAktif.nama,
      kelas: siswaAktif.kelas,
      tugasKe: Number(nomorTerpilihFinal),
      materi: materiOtomatis,
      tglPengajuan: new Date().toISOString().split("T")[0],
      tglPeriksa: "-",
      responGuru: "Menunggu Respon",
      status: "-",
      nilaiHuruf: "-",
      nilaiAngka: "-",
      catatanGuru: "-",
    });
    alert("Pengajuan asistensi berhasil dikirim!");
  };

    return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="text-sm text-blue-900">
          <strong>Nama Siswa:</strong> {siswaAktif?.nama} |{" "}
          <strong>Kelas:</strong> {siswaAktif?.kelas}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-blue-700">Ganti Akun Simulasi:</span>
          <select
            value={siswaAktifId}
            onChange={(e) => setSiswaAktifId(Number(e.target.value))}
            className="border border-blue-300 rounded px-2 py-1 bg-white"
          >
            {daftarSiswa.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama} ({s.kelas})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ringkasan Kehadiran & Nilai Akhir Siswa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-500">
          <p className="text-xs text-slate-500 font-semibold uppercase">
            Rekap Kehadiran
          </p>
          <p className="text-sm font-bold text-slate-800 mt-1">
            Hadir: {jmlHadir} | Sakit: {jmlSakit} | Izin: {jmlIzin} | Alpa:{" "}
            {jmlAlpa}
          </p>
        </div>
             <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-emerald-500">
       <p className="text-xs text-slate-500 font-semibold uppercase">
         Nilai Akhir (Sementara)
       </p>
       <p className="text-sm font-bold text-emerald-700 mt-1">
         Nilai: {nilaiAkhirAngka} ({tugasTuntas.length} dari{" "}
         {daftarTugas.length} Tugas Tuntas)
       </p>
     </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white p-5 rounded-xl shadow-sm space-y-4"
      >
        <h2 className="font-semibold text-lg border-b pb-2">
          + Ajukan Asistensi Tugas
        </h2>

        {pilihanTugasTersedia.length === 0 ? (
          <p className="text-sm text-emerald-700 bg-emerald-50 p-3 rounded-lg font-medium">
            Selamat! Seluruh tugas yang diberikan guru sudah berstatus Tuntas.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tugas Ke-
                </label>
                <select
                  value={nomorTerpilihFinal}
                  onChange={(e) => setTugasDipilih(Number(e.target.value))}
                  className="w-full border rounded-lg p-2 text-sm bg-white"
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
                  className="w-full border rounded-lg p-2 text-sm bg-slate-100 text-slate-700 cursor-not-allowed font-medium"
                />
              </div>
            </div>

            {sedangMenungguRespon ? (
              <div className="bg-amber-50 border border-amber-300 text-amber-800 px-4 py-2.5 rounded-lg text-sm font-medium">
                Pengajuan belum ada respon dari Guru
              </div>
            ) : (
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-medium"
              >
                Kirim Pengajuan
              </button>
            )}
          </>
        )}
      </form>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b font-semibold">
          Riwayat Kartu Kontrol Saya
        </div>
        <div className="overflow-x-auto">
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
              {riwayatSiswaAktif.map((item, index) => (
                <tr key={item.id}>
                  <td className="p-3">{index + 1}</td>
                  <td className="p-3 text-slate-500">{item.tglPengajuan}</td>
                  <td className="p-3 font-medium">Tugas {item.tugasKe}</td>
                  <td className="p-3">{item.materi}</td>
                  <td className="p-3 text-slate-500">{item.tglPeriksa}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        item.responGuru === "Sudah Direspon"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.responGuru}
                    </span>
                  </td>
                  <td className="p-3">
                    {item.status === "-" ? (
                      "-"
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          item.status === "Tuntas"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {item.status}
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-bold">{item.nilaiHuruf}</td>
                  <td className="p-3 text-slate-600">{item.catatanGuru}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

