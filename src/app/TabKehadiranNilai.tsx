"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "./supabase";
import * as XLSX from "xlsx";
import {
  Siswa,
  Penugasan,
  LogAsistensi,
  Kehadiran,
  hitungNilaiHurufAkhir,
} from "./types";

type Props = {
  mode: "kehadiran" | "nilai_akhir";
  daftarSiswa: Siswa[];
  daftarTugas: Penugasan[];
  dataAsistensi: LogAsistensi[];
  dataKehadiran: Kehadiran[];
  setDataKehadiran: React.Dispatch<React.SetStateAction<Kehadiran[]>>;
  idPlottingAktif?: string | null;
  kelasHeader?: string;
  namaMapelHeader?: string;
};

const MAP_KODE_KE_STATUS: Record<string, "Hadir" | "Sakit" | "Izin" | "Alpa"> = {
  H: "Hadir",
  S: "Sakit",
  I: "Izin",
  A: "Alpa",
};

const MAP_STATUS_KE_KODE: Record<string, string> = {
  Hadir: "H",
  Sakit: "S",
  Izin: "I",
  Alpa: "A",
};

export default function TabKehadiranNilai({
  mode,
  daftarSiswa,
  daftarTugas,
  dataAsistensi,
  dataKehadiran,
  setDataKehadiran,
  idPlottingAktif = null,
  kelasHeader = "Semua",
  namaMapelHeader = "Semua",
}: Props) {
  const hariIni = new Date().toISOString().split("T")[0];
  const [bulanRekap, setBulanRekap] = useState(hariIni.slice(0, 7));
  const [filterKelas, setFilterKelas] = useState(kelasHeader || "Semua");

  useEffect(() => {
    if (kelasHeader) {
      setFilterKelas(kelasHeader);
    }
  }, [kelasHeader]);

  const daftarKelasUnik = Array.from(
    new Set(daftarSiswa.map((s) => s.kelas))
  ).sort();

  const siswaTerfilter = daftarSiswa.filter(
    (s) => filterKelas === "Semua" || s.kelas === filterKelas
  );

  // Filter data kehadiran & tugas sesuai Mata Pelajaran/Plotting aktif
  const kehadiranSesuaiMapel = dataKehadiran.filter((k) =>
    idPlottingAktif ? k.idPlotting === idPlottingAktif : true
  );

  const tugasSesuaiMapel = daftarTugas.filter((t) =>
    idPlottingAktif ? t.idPlotting === idPlottingAktif : true
  );

  const asistensiSesuaiMapel = dataAsistensi.filter((a) =>
    idPlottingAktif ? a.idPlotting === idPlottingAktif : true
  );

  const [tahunStr, bulanStr] = bulanRekap.split("-");
  const jumlahHari = new Date(
    Number(tahunStr),
    Number(bulanStr),
    0
  ).getDate();
  const daftarTanggal = Array.from({ length: jumlahHari }, (_, i) => i + 1);

  const handleKlikSelTanggal = async (siswaId: number, hariKe: number) => {
    const tglStr = `${bulanRekap}-${String(hariKe).padStart(2, "0")}`;
    const cekAda = kehadiranSesuaiMapel.find(
      (k) => k.siswaId === siswaId && k.tanggal === tglStr
    );

    const urutanKode = ["", "H", "S", "I", "A"];
    const kodeSekarang = cekAda ? MAP_STATUS_KE_KODE[cekAda.status] || "" : "";
    const indeksBerikutnya =
      (urutanKode.indexOf(kodeSekarang) + 1) % urutanKode.length;
    const kodeBaru = urutanKode[indeksBerikutnya];

    if (!kodeBaru) {
      if (cekAda) {
        await supabase.from("kehadiran").delete().eq("id", cekAda.id);
        setDataKehadiran(dataKehadiran.filter((k) => k.id !== cekAda.id));
      }
    } else {
      const statusBaru = MAP_KODE_KE_STATUS[kodeBaru];
      if (cekAda) {
        const { error } = await supabase
          .from("kehadiran")
          .update({ status: statusBaru })
          .eq("id", cekAda.id);

        if (error) {
          alert("Gagal memperbarui kehadiran: " + error.message);
          return;
        }
        setDataKehadiran(
          dataKehadiran.map((k) =>
            k.id === cekAda.id ? { ...k, status: statusBaru } : k
          )
        );
      } else {
        const { data, error } = await supabase
          .from("kehadiran")
          .insert([
            {
              siswa_id: siswaId,
              tanggal: tglStr,
              status: statusBaru,
              id_plotting: idPlottingAktif || null,
            },
          ])
          .select()
          .single();

        if (error) {
          alert("Gagal menyimpan kehadiran: " + error.message);
          return;
        }
        if (data) {
          setDataKehadiran([
            ...dataKehadiran,
            {
              id: data.id,
              siswaId,
              tanggal: tglStr,
              status: statusBaru,
              idPlotting: idPlottingAktif || null,
            },
          ]);
        }
      }
    }
  };
  const handleExportAbsenBulanan = () => {
    const rows = siswaTerfilter.map((s, idx) => {
      const baris: Record<string, string | number> = {
        No: idx + 1,
        "Nama Siswa": s.nama,
        Kelas: s.kelas,
      };
      let h = 0, sk = 0, iz = 0, al = 0;
      daftarTanggal.forEach((tgl) => {
        const tglStr = `${bulanRekap}-${String(tgl).padStart(2, "0")}`;
        const found = kehadiranSesuaiMapel.find(
          (k) => k.siswaId === s.id && k.tanggal === tglStr
        );
        const kode = found ? MAP_STATUS_KE_KODE[found.status] : "";
        baris[String(tgl)] = kode;
        if (kode === "H") h++;
        if (kode === "S") sk++;
        if (kode === "I") iz++;
        if (kode === "A") al++;
      });
      baris["H"] = h;
      baris["S"] = sk;
      baris["I"] = iz;
      baris["A"] = al;
      return baris;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Absensi_${bulanRekap}`);
    XLSX.writeFile(wb, `Absensi_${namaMapelHeader}_${filterKelas}_${bulanRekap}.xlsx`);
  };

  if (mode === "kehadiran") {
    return (
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b bg-slate-50 flex flex-wrap justify-between items-center gap-3">
          <div>
            <span className="font-semibold block">
              Buku Kehadiran Bulanan ({bulanRekap}) •{" "}
              <span className="text-blue-700">{namaMapelHeader}</span>
            </span>
            <span className="text-xs text-slate-500">
              Klik kotak tanggal untuk mengisi: H (Hadir), S (Sakit), I (Izin), A (Alpa)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="month"
              value={bulanRekap}
              onChange={(e) => setBulanRekap(e.target.value)}
              className="border rounded px-2.5 py-1.5 bg-white"
            />
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="border rounded px-2.5 py-1.5 bg-white"
            >
              <option value="Semua">Semua Kelas</option>
              {daftarKelasUnik.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <button
              onClick={handleExportAbsenBulanan}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded font-medium"
            >
              Download Excel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] text-center border-collapse table-fixed">
            <thead className="bg-slate-100 text-slate-700 border-b">
              <tr>
                <th className="py-1.5 px-1 border-r w-7">No</th>
                <th className="py-1.5 px-2 border-r text-left w-36 truncate">
                  Nama Siswa
                </th>
                {daftarTanggal.map((tgl) => (
                  <th key={tgl} className="py-1.5 px-0 border-r w-6">
                    {tgl}
                  </th>
                ))}
                <th className="py-1.5 px-0.5 border-r w-6 bg-emerald-50 text-emerald-800">
                  H
                </th>
                <th className="py-1.5 px-0.5 border-r w-6 bg-amber-50 text-amber-800">
                  S
                </th>
                <th className="py-1.5 px-0.5 border-r w-6 bg-blue-50 text-blue-800">
                  I
                </th>
                <th className="py-1.5 px-0.5 w-6 bg-red-50 text-red-800">A</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {siswaTerfilter.map((s, idx) => {
                const absenBulanIni = kehadiranSesuaiMapel.filter(
                  (k) =>
                    k.siswaId === s.id && k.tanggal.startsWith(bulanRekap)
                );
                const h = absenBulanIni.filter((a) => a.status === "Hadir").length;
                const sk = absenBulanIni.filter((a) => a.status === "Sakit").length;
                const iz = absenBulanIni.filter((a) => a.status === "Izin").length;
                const al = absenBulanIni.filter((a) => a.status === "Alpa").length;

                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-1.5 px-1 border-r">{idx + 1}</td>
                    <td
                      className="py-1.5 px-2 border-r text-left font-medium truncate"
                      title={s.nama}
                    >
                      {s.nama}
                    </td>
                    {daftarTanggal.map((tgl) => {
                      const tglStr = `${bulanRekap}-${String(tgl).padStart(
                        2,
                        "0"
                      )}`;
                      const found = absenBulanIni.find(
                        (k) => k.tanggal === tglStr
                      );
                      const kode = found ? MAP_STATUS_KE_KODE[found.status] : "";

                      const warnaSel =
                        kode === "H"
                          ? "bg-emerald-100 text-emerald-800 font-bold"
                          : kode === "S"
                          ? "bg-amber-100 text-amber-800 font-bold"
                          : kode === "I"
                          ? "bg-blue-100 text-blue-800 font-bold"
                          : kode === "A"
                          ? "bg-red-100 text-red-800 font-bold"
                          : "text-slate-300 hover:bg-slate-100";

                      return (
                        <td
                          key={tgl}
                          onClick={() => handleKlikSelTanggal(s.id, tgl)}
                          className={`py-1.5 px-0 border-r cursor-pointer select-none transition ${warnaSel}`}
                        >
                          {kode || "-"}
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-0.5 border-r font-bold text-emerald-700 bg-emerald-50/40">
                      {h}
                    </td>
                    <td className="py-1.5 px-0.5 border-r font-bold text-amber-700 bg-amber-50/40">
                      {sk}
                    </td>
                    <td className="py-1.5 px-0.5 border-r font-bold text-blue-700 bg-blue-50/40">
                      {iz}
                    </td>
                    <td className="py-1.5 px-0.5 font-bold text-red-700 bg-red-50/40">
                      {al}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

    const rekapNilaiSiswa = siswaTerfilter.map((siswa) => {
    const tugasTuntas = asistensiSesuaiMapel.filter(
      (d) => d.siswaId === siswa.id && d.status === "Tuntas"
    );
    const totalNilai = tugasTuntas.reduce(
      (acc, cur) => acc + Number(cur.nilaiAngka || 0),
      0
    );
    const rataRata =
      tugasTuntas.length > 0
        ? Math.round(totalNilai / tugasTuntas.length)
        : 0;
    const predikat =
      tugasTuntas.length > 0 ? hitungNilaiHurufAkhir(rataRata) : "-";

    const absenSiswa = kehadiranSesuaiMapel.filter((k) => k.siswaId === siswa.id);
    const jmlHadir = absenSiswa.filter((k) => k.status === "Hadir").length;

    return {
      ...siswa,
      jumlahTuntas: tugasTuntas.length,
      totalTugas: tugasSesuaiMapel.length,
      jmlHadir,
      totalPertemuan: absenSiswa.length,
      rataRata: tugasTuntas.length > 0 ? rataRata : "-",
      predikat,
    };
  });

  const handleExportNilai = () => {
    const dataExcel = rekapNilaiSiswa.map((r, i) => ({
      No: i + 1,
      NISN: r.nisn,
      "Nama Siswa": r.nama,
      Kelas: r.kelas,
      "Tugas Tuntas": `${r.jumlahTuntas}/${r.totalTugas}`,
      Kehadiran: `${r.jmlHadir}/${r.totalPertemuan}`,
      "Nilai Akhir Angka": r.rataRata,
      "Nilai Akhir Huruf": r.predikat,
    }));
    const ws = XLSX.utils.json_to_sheet(dataExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Nilai_Akhir");
    XLSX.writeFile(wb, `Rekap_Nilai_${namaMapelHeader}_${filterKelas}.xlsx`);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 border-b bg-slate-50 flex flex-wrap justify-between items-center gap-3">
        <span className="font-semibold">
          Rekap Nilai Akhir Siswa •{" "}
          <span className="text-blue-700">{namaMapelHeader}</span>
        </span>
        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            className="border rounded px-2.5 py-1.5 bg-white"
          >
            <option value="Semua">Semua Kelas</option>
            {daftarKelasUnik.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <button
            onClick={handleExportNilai}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded font-medium"
          >
            Download Excel Nilai Akhir
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b text-slate-600">
            <tr>
              <th className="p-3">No</th>
              <th className="p-3">NISN</th>
              <th className="p-3">Nama Siswa</th>
              <th className="p-3">Kelas</th>
              <th className="p-3">Tugas Tuntas</th>
              <th className="p-3">Kehadiran</th>
              <th className="p-3">Nilai Akhir (Angka)</th>
              <th className="p-3">Predikat</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rekapNilaiSiswa.map((r, idx) => (
              <tr key={r.id}>
                <td className="p-3">{idx + 1}</td>
                <td className="p-3 text-slate-500">{r.nisn}</td>
                <td className="p-3 font-medium">{r.nama}</td>
                <td className="p-3">{r.kelas}</td>
                <td className="p-3">
                  {r.jumlahTuntas} / {r.totalTugas}
                </td>
                <td className="p-3">
                  {r.jmlHadir} / {r.totalPertemuan} Hadir
                </td>
                <td className="p-3 font-bold">{r.rataRata}</td>
                <td className="p-3 font-bold text-emerald-700">{r.predikat}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
