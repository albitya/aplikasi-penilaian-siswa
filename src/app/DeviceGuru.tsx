"use client";

import React, { useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "./supabase";
import {
  Siswa,
  Penugasan,
  LogAsistensi,
  Kehadiran,
  KONVERSI_NILAI,
} from "./types";
import TabKehadiranNilai from "./TabKehadiranNilai";

type Props = {
  daftarSiswa: Siswa[];
  setDaftarSiswa: React.Dispatch<React.SetStateAction<Siswa[]>>;
  daftarTugas: Penugasan[];
  setDaftarTugas: React.Dispatch<React.SetStateAction<Penugasan[]>>;
  dataAsistensi: LogAsistensi[];
  dataKehadiran: Kehadiran[];
  setDataKehadiran: React.Dispatch<React.SetStateAction<Kehadiran[]>>;
  onSimpanValidasi: (
    id: number,
    status: "Belum Tuntas" | "Tuntas",
    nilaiHuruf: string,
    nilaiAngka: number,
    catatan: string
  ) => void;
};

export default function DeviceGuru({
  daftarSiswa,
  setDaftarSiswa,
  daftarTugas,
  setDaftarTugas,
  dataAsistensi,
  dataKehadiran,
  setDataKehadiran,
  onSimpanValidasi,
}: Props) {
   const [tabGuru, setTabGuru] = useState<
    | "pengajuan"
    | "tuntas"
    | "kehadiran"
    | "nilai_akhir"
    | "siswa"
    | "penugasan"
  >("siswa");

  const [filterKelasTuntas, setFilterKelasTuntas] = useState("Semua");
  const [filterSiswaTuntas, setFilterSiswaTuntas] = useState("Semua");
  const [filterKelasDb, setFilterKelasDb] = useState("Semua");

  const [namaSiswaBaru, setNamaSiswaBaru] = useState("");
  const [nisnBaru, setNisnBaru] = useState("");
  const [kelasSiswaBaru, setKelasSiswaBaru] = useState("");
  const [nomorTugasBaru, setNomorTugasBaru] = useState<number>(4);
  const [materiTugasBaru, setMateriTugasBaru] = useState("");

  const [editNomorTugas, setEditNomorTugas] = useState<number | null>(null);
  const [editMateriTugas, setEditMateriTugas] = useState("");

  const [editId, setEditId] = useState<number | null>(null);
  const [statusGuru, setStatusGuru] = useState<"Belum Tuntas" | "Tuntas">(
    "Tuntas"
  );
  const [nilaiHurufInput, setNilaiHurufInput] = useState("A");
  const [nilaiAngkaInput, setNilaiAngkaInput] = useState<number>(90);
  const [catatanInput, setCatatanInput] = useState("");

  const daftarKelasUnik = Array.from(
    new Set(daftarSiswa.map((s) => s.kelas))
  ).sort();

  const handleUbahNilaiHuruf = (hurufBaru: string) => {
    setNilaiHurufInput(hurufBaru);
    setNilaiAngkaInput(KONVERSI_NILAI[hurufBaru] || 90);
  };

    const handleTambahSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSiswaBaru.trim()) return;

    const { data, error } = await supabase
      .from("siswa")
      .insert([
        {
          nisn: nisnBaru.trim(),
          nama: namaSiswaBaru.trim(),
          kelas: kelasSiswaBaru.trim(),
        },
      ])
      .select()
      .single();

    if (error) {
      alert("Gagal menyimpan siswa (pastikan NISN belum terdaftar): " + error.message);
      return;
    }

    if (data) {
      setDaftarSiswa([...daftarSiswa, data]);
      setNamaSiswaBaru("");
      setNisnBaru("");
      setKelasSiswaBaru("");
      alert("Data siswa berhasil disimpan ke database!");
    }
  };

  const handleDownloadTemplate = () => {
    const contoh = [
      { NISN: "0089991111", "Nama Siswa": "Contoh Nama Siswa", Kelas: "XII TKJ 1" },
    ];
    const ws = XLSX.utils.json_to_sheet(contoh);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template_Siswa");
    XLSX.writeFile(wb, "Template_Database_Siswa.xlsx");
  };

  const handleUploadExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const wb = XLSX.read(evt.target?.result, { type: "binary" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);
      const baru = rows
        .map((r) => ({
          nisn: String(r["NISN"] || r["nisn"] || "").trim(),
          nama: String(r["Nama Siswa"] || r["Nama"] || "").trim(),
          kelas: String(r["Kelas"] || r["kelas"] || "").trim(),
        }))
        .filter((s) => s.nisn !== "" && s.nama !== "" && s.kelas !== "");

      if (baru.length === 0) {
        alert("Format kolom Excel tidak sesuai.");
        return;
      }

      const { data, error } = await supabase
        .from("siswa")
        .upsert(baru, { onConflict: "nisn" })
        .select();

      if (error) {
        alert("Gagal mengimpor Excel: " + error.message);
      } else if (data) {
        const resAll = await supabase
          .from("siswa")
          .select("*")
          .order("nama", { ascending: true });
        if (resAll.data) setDaftarSiswa(resAll.data);
        alert(`Berhasil mengimpor ${data.length} data siswa ke Supabase!`);
      }
      e.target.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const handleTambahTugas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materiTugasBaru.trim()) return;
    if (daftarTugas.some((t) => t.nomorTugas === nomorTugasBaru)) {
      alert("Nomor tugas tersebut sudah ada! Gunakan tombol Edit pada tabel.");
      return;
    }

    const { error } = await supabase.from("penugasan").insert([
      { nomor_tugas: nomorTugasBaru, materi: materiTugasBaru.trim() },
    ]);

    if (error) {
      alert("Gagal menyimpan penugasan: " + error.message);
      return;
    }

    setDaftarTugas(
      [...daftarTugas, { nomorTugas: nomorTugasBaru, materi: materiTugasBaru.trim() }].sort(
        (a, b) => a.nomorTugas - b.nomorTugas
      )
    );
    setNomorTugasBaru(nomorTugasBaru + 1);
    setMateriTugasBaru("");
    alert("Penugasan berhasil disimpan ke database!");
  };

  const handleSimpanEditTugas = async (nomor: number) => {
    if (!editMateriTugas.trim()) return;

    const { error } = await supabase
      .from("penugasan")
      .update({ materi: editMateriTugas.trim() })
      .eq("nomor_tugas", nomor);

    if (error) {
      alert("Gagal mengubah penugasan: " + error.message);
      return;
    }

    setDaftarTugas(
      daftarTugas.map((t) =>
        t.nomorTugas === nomor ? { ...t, materi: editMateriTugas.trim() } : t
      )
    );
    setEditNomorTugas(null);
    setEditMateriTugas("");
  };

  const handleHapusTugas = async (nomor: number) => {
    if (!confirm(`Yakin ingin menghapus Tugas ${nomor}?`)) return;

    const { error } = await supabase
      .from("penugasan")
      .delete()
      .eq("nomor_tugas", nomor);

    if (error) {
      alert("Gagal menghapus penugasan: " + error.message);
      return;
    }

    setDaftarTugas(daftarTugas.filter((t) => t.nomorTugas !== nomor));
  };

  return (
    <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTabGuru("siswa")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "siswa"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Database Siswa
        </button>
        <button
          onClick={() => setTabGuru("kehadiran")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "kehadiran"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Kehadiran
        </button>
        <button
          onClick={() => setTabGuru("penugasan")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "penugasan"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Daftar Penugasan
        </button>
        <button
          onClick={() => setTabGuru("pengajuan")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "pengajuan"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Daftar Responsi (
          {dataAsistensi.filter((d) => d.responGuru === "Menunggu Respon").length})
        </button>
        <button
          onClick={() => setTabGuru("tuntas")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "tuntas"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Daftar Ketuntasan
        </button>
        <button
          onClick={() => setTabGuru("nilai_akhir")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tabGuru === "nilai_akhir"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-700 border"
          }`}
        >
          Nilai Akhir
        </button>

              {(tabGuru === "kehadiran" || tabGuru === "nilai_akhir") && (
        <TabKehadiranNilai
          mode={tabGuru}
          daftarSiswa={daftarSiswa}
          daftarTugas={daftarTugas}
          dataAsistensi={dataAsistensi}
          dataKehadiran={dataKehadiran}
          setDataKehadiran={setDataKehadiran}
        />
      )}
  
      </div>

      {tabGuru === "pengajuan" && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b bg-emerald-50">
            <h2 className="font-semibold text-emerald-900">
              Daftar Pengajuan Menunggu Respon
            </h2>
          </div>
          <div className="divide-y">
            {dataAsistensi.filter((d) => d.responGuru === "Menunggu Respon")
              .length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Tidak ada pengajuan baru yang menunggu respon.
              </p>
            ) : (
              dataAsistensi
                .filter((d) => d.responGuru === "Menunggu Respon")
                .map((item) => (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase text-blue-600">
                          {item.kelas} • Tugas {item.tugasKe}
                        </span>
                        <h3 className="font-bold text-base">{item.namaSiswa}</h3>
                        <p className="text-sm text-slate-600">
                          Materi: <strong>{item.materi}</strong> (Diajukan:{" "}
                          {item.tglPengajuan})
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setEditId(item.id);
                          setStatusGuru("Tuntas");
                          setNilaiHurufInput("A");
                          setNilaiAngkaInput(90);
                          setCatatanInput("");
                        }}
                        className="bg-slate-800 hover:bg-slate-900 text-white text-xs px-4 py-2 rounded-lg"
                      >
                        Periksa
                      </button>
                    </div>

                    {editId === item.id && (
                      <div className="bg-slate-50 p-4 rounded-lg border space-y-3 mt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Nilai Huruf
                            </label>
                            <select
                              value={nilaiHurufInput}
                              onChange={(e) =>
                                handleUbahNilaiHuruf(e.target.value)
                              }
                              disabled={statusGuru !== "Tuntas"}
                              className="w-full border rounded p-2 text-sm bg-white disabled:bg-slate-200"
                            >
                              {Object.keys(KONVERSI_NILAI).map((huruf) => (
                                <option key={huruf} value={huruf}>
                                  {huruf}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Angka
                            </label>
                            <input
                              type="text"
                              value={
                                statusGuru === "Tuntas" ? nilaiAngkaInput : "-"
                              }
                              readOnly
                              disabled
                              className="w-full border rounded p-2 text-sm bg-slate-200 text-slate-700 font-bold cursor-not-allowed"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Catatan
                            </label>
                            <input
                              type="text"
                              placeholder="Catatan guru..."
                              value={catatanInput}
                              onChange={(e) => setCatatanInput(e.target.value)}
                              className="w-full border rounded p-2 text-sm bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Status
                            </label>
                            <select
                              value={statusGuru}
                              onChange={(e) =>
                                setStatusGuru(
                                  e.target.value as "Belum Tuntas" | "Tuntas"
                                )
                              }
                              className="w-full border rounded p-2 text-sm bg-white"
                            >
                              <option value="Tuntas">Tuntas</option>
                              <option value="Belum Tuntas">Belum Tuntas</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => setEditId(null)}
                            className="text-xs text-slate-600 px-3 py-1.5"
                          >
                            Batal
                          </button>
                          <button
                            onClick={() => {
                              onSimpanValidasi(
                                item.id,
                                statusGuru,
                                nilaiHurufInput,
                                nilaiAngkaInput,
                                catatanInput
                              );
                              setEditId(null);
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-4 py-1.5 rounded-lg font-medium"
                          >
                            Simpan Hasil
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {tabGuru === "tuntas" && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b bg-slate-50 flex flex-col sm:flex-row justify-between gap-3">
            <span className="font-semibold">Daftar Nilai Tuntas</span>
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={filterKelasTuntas}
                onChange={(e) => {
                  setFilterKelasTuntas(e.target.value);
                  setFilterSiswaTuntas("Semua");
                }}
                className="border rounded px-2.5 py-1.5 bg-white"
              >
                <option value="Semua">Semua Kelas</option>
                {daftarKelasUnik.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>
              <select
                value={filterSiswaTuntas}
                onChange={(e) => setFilterSiswaTuntas(e.target.value)}
                className="border rounded px-2.5 py-1.5 bg-white"
              >
                <option value="Semua">Semua Siswa</option>
                {daftarSiswa
                  .filter(
                    (s) =>
                      filterKelasTuntas === "Semua" ||
                      s.kelas === filterKelasTuntas
                  )
                  .map((s) => (
                    <option key={s.id} value={s.nama}>
                      {s.nama}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-slate-600">
                <tr>
                  <th className="p-3">Nama Siswa</th>
                  <th className="p-3">Kelas</th>
                  <th className="p-3">Tugas Ke</th>
                  <th className="p-3">Materi</th>
                  <th className="p-3">Tgl Periksa</th>
                  <th className="p-3">Nilai (Huruf / Angka)</th>
                  <th className="p-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {dataAsistensi
                  .filter((d) => d.status === "Tuntas")
                  .filter(
                    (d) =>
                      filterKelasTuntas === "Semua" ||
                      d.kelas === filterKelasTuntas
                  )
                  .filter(
                    (d) =>
                      filterSiswaTuntas === "Semua" ||
                      d.namaSiswa === filterSiswaTuntas
                  )
                  .map((item) => (
                    <tr key={item.id}>
                      <td className="p-3 font-medium">{item.namaSiswa}</td>
                      <td className="p-3">{item.kelas}</td>
                      <td className="p-3">Tugas {item.tugasKe}</td>
                      <td className="p-3">{item.materi}</td>
                      <td className="p-3 text-slate-500">{item.tglPeriksa}</td>
                      <td className="p-3 font-bold text-emerald-700">
                        {item.nilaiHuruf} ({item.nilaiAngka})
                      </td>
                      <td className="p-3 text-slate-600">{item.catatanGuru}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tabGuru === "siswa" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-5 rounded-xl shadow-sm space-y-4">
            <h3 className="font-semibold border-b pb-2">
              Input Database Siswa
            </h3>
            <form onSubmit={handleTambahSiswa} className="space-y-3">
              <input
                type="text"
                placeholder="Nama Siswa"
                value={namaSiswaBaru}
                onChange={(e) => setNamaSiswaBaru(e.target.value)}
                className="w-full border rounded-lg p-2 text-sm"
                required
              />
              <input
                type="text"
                placeholder="NISN"
                value={nisnBaru}
                onChange={(e) => setNisnBaru(e.target.value)}
                className="w-full border rounded-lg p-2 text-sm"
                required
              />
              <input
                type="text"
                placeholder="Kelas (Contoh: XII TKJ 1)"
                value={kelasSiswaBaru}
                onChange={(e) => setKelasSiswaBaru(e.target.value)}
                className="w-full border rounded-lg p-2 text-sm"
                required
              />
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium w-full"
              >
                Simpan Siswa
              </button>
            </form>

            <div className="pt-3 border-t space-y-2">
              <p className="text-xs font-semibold text-slate-600">
                Impor Massal dari Excel (.xlsx / .csv):
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="w-full border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium"
              >
                Download Template Excel
              </button>
              <label className="block w-full text-center bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer">
                Upload File Excel
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleUploadExcel}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
              <span className="font-semibold text-sm">Daftar Nama Siswa</span>
              <select
                value={filterKelasDb}
                onChange={(e) => setFilterKelasDb(e.target.value)}
                className="border rounded px-2.5 py-1 text-xs bg-white"
              >
                <option value="Semua">Semua Kelas</option>
                {daftarKelasUnik.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-slate-600">
                  <tr>
                    <th className="p-3">No</th>
                    <th className="p-3">NISN</th>
                    <th className="p-3">Nama Siswa</th>
                    <th className="p-3">Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {daftarSiswa
                    .filter(
                      (s) =>
                        filterKelasDb === "Semua" || s.kelas === filterKelasDb
                    )
                    .map((s, idx) => (
                      <tr key={s.id}>
                        <td className="p-3">{idx + 1}</td>
                        <td className="p-3 text-slate-500">{s.nisn}</td>
                        <td className="p-3 font-medium">{s.nama}</td>
                        <td className="p-3">{s.kelas}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tabGuru === "penugasan" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-5 rounded-xl shadow-sm space-y-4">
            <h3 className="font-semibold border-b pb-2">Tambah Penugasan</h3>
            <form onSubmit={handleTambahTugas} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Nomor Tugas
                </label>
                <input
                  type="number"
                  min={1}
                  value={nomorTugasBaru}
                  onChange={(e) => setNomorTugasBaru(Number(e.target.value))}
                  className="w-full border rounded-lg p-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Materi Tugas
                </label>
                <input
                  type="text"
                  placeholder="Judul materi tugas..."
                  value={materiTugasBaru}
                  onChange={(e) => setMateriTugasBaru(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm"
                  required
                />
              </div>
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium w-full"
              >
                Simpan Penugasan
              </button>
            </form>
          </div>

          <div className="md:col-span-2 bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50 font-semibold text-sm">
              Daftar Penugasan Aktif
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-slate-600">
                  <tr>
                    <th className="p-3 w-28">Nomor</th>
                    <th className="p-3">Materi Tugas</th>
                    <th className="p-3 w-36 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {daftarTugas.map((t) => (
                    <tr key={t.nomorTugas}>
                      <td className="p-3 font-medium">Tugas {t.nomorTugas}</td>
                      <td className="p-3">
                        {editNomorTugas === t.nomorTugas ? (
                          <input
                            type="text"
                            value={editMateriTugas}
                            onChange={(e) => setEditMateriTugas(e.target.value)}
                            className="w-full border rounded px-2 py-1 text-sm bg-white"
                          />
                        ) : (
                          t.materi
                        )}
                      </td>
                      <td className="p-3 text-right space-x-2">
                        {editNomorTugas === t.nomorTugas ? (
                          <>
                            <button
                              onClick={() => handleSimpanEditTugas(t.nomorTugas)}
                              className="text-xs bg-emerald-600 text-white px-2.5 py-1 rounded hover:bg-emerald-700"
                            >
                              Simpan
                            </button>
                            <button
                              onClick={() => setEditNomorTugas(null)}
                              className="text-xs text-slate-600 hover:underline"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setEditNomorTugas(t.nomorTugas);
                                setEditMateriTugas(t.materi);
                              }}
                              className="text-xs text-blue-600 hover:underline font-medium"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleHapusTugas(t.nomorTugas)}
                              className="text-xs text-red-600 hover:underline font-medium"
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
