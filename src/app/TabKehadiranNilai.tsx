"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "./supabase";
import * as XLSX from "xlsx";
import { Siswa, Penugasan, LogAsistensi, Kehadiran } from "./types";
import { tambahAntreanOffline } from "./offlineSync";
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
  intervalPredikat?: Record<"A" | "B" | "C" | "D", { min: number; max: number }>;
};


type BobotNilai = {
  kehadiran: number;
  tugas: number;
  uts: number;
  uas: number;
  persenHadir?: number;
  persenSakit?: number;
  persenIzin?: number;
  persenAlpa?: number;
};

type PengaturanKktp = {
  batasMinimal: number;
  labelKetercapaian: "Tuntas" | "Kompeten" | "Mampu";
};

type NilaiUjianSiswa = Record<
  number,
  {
    uts?: string;
    uas?: string;
  }
>;

const BOBOT_DEFAULT: BobotNilai = {
  kehadiran: 10,
  tugas: 20,
  uts: 30,
  uas: 40,
  persenHadir: 90,
  persenSakit: 5,
  persenIzin: 3.5,
  persenAlpa: 1.5,
};

const KKTP_DEFAULT: PengaturanKktp = {
  batasMinimal: 75,
  labelKetercapaian: "Tuntas",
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

const DAFTAR_PERTEMUAN = Array.from({ length: 20 }, (_, i) => i + 1);

const formatKodePertemuan = (pertemuanKe: number) =>
  `P-${String(pertemuanKe).padStart(2, "0")}`;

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
  intervalPredikat = {
    A: { min: 90, max: 100 },
    B: { min: 80, max: 89 },
    C: { min: 70, max: 79 },
    D: { min: 0, max: 69 },
  },
}: Props) {
  const [tanggalPertemuan, setTanggalPertemuan] = useState<
    Record<number, string>
  >({});
  const [bobot, setBobot] = useState<BobotNilai>(BOBOT_DEFAULT);
  const [kktp, setKktp] = useState<PengaturanKktp>(KKTP_DEFAULT);
  const [nilaiUjian, setNilaiUjian] = useState<NilaiUjianSiswa>({});
  const [cariSiswa, setCariSiswa] = useState<string>("");


  const hitungPredikatNilai = (nilai: number): string => {
    const angka = Math.round(Number(nilai));
    if (isNaN(angka)) return "-";
    for (const huruf of ["A", "B", "C", "D"] as const) {
      const batas = intervalPredikat[huruf];
      if (batas && angka >= batas.min && angka <= batas.max) {
        return huruf;
      }
    }
    return "-";
  };

  const kunciPlotting = `tgl_pertemuan_${idPlottingAktif || "default"}`;
  const kunciBobot = `bobot_nilai_${idPlottingAktif || "default"}`;
  const kunciKktp = `kktp_nilai_${idPlottingAktif || "default"}`;
  const kunciUjian = `nilai_ujian_${idPlottingAktif || "default"}`;

  useEffect(() => {
    if (!idPlottingAktif) return;
    let aktif = true;

    const muatSemuaPengaturan = async () => {
      try {
        const lokalTgl = localStorage.getItem(kunciPlotting);
        setTanggalPertemuan(lokalTgl ? JSON.parse(lokalTgl) : {});

        const lokalBobot = localStorage.getItem(kunciBobot);
        setBobot(lokalBobot ? JSON.parse(lokalBobot) : BOBOT_DEFAULT);

        const lokalKktp = localStorage.getItem(kunciKktp);
        setKktp(lokalKktp ? JSON.parse(lokalKktp) : KKTP_DEFAULT);

        const lokalUjian = localStorage.getItem(kunciUjian);
        setNilaiUjian(lokalUjian ? JSON.parse(lokalUjian) : {});

        const { data } = await supabase
          .from("pengaturan_aplikasi")
          .select("kunci, nilai")
          .in("kunci", [kunciPlotting, kunciBobot, kunciKktp, kunciUjian]);

        if (data && aktif) {
          data.forEach((row) => {
            if (!row.nilai) return;
            localStorage.setItem(row.kunci, row.nilai);
            if (row.kunci === kunciPlotting) {
              setTanggalPertemuan(JSON.parse(row.nilai));
            } else if (row.kunci === kunciBobot) {
              setBobot(JSON.parse(row.nilai));
            } else if (row.kunci === kunciKktp) {
              setKktp(JSON.parse(row.nilai));
            } else if (row.kunci === kunciUjian) {
              setNilaiUjian(JSON.parse(row.nilai));
            }
          });
        }
      } catch { }
    };

    muatSemuaPengaturan();
    return () => {
      aktif = false;
    };
  }, [kunciPlotting, kunciBobot, kunciKktp, kunciUjian, idPlottingAktif]);

  const simpanKePengaturan = async (kunci: string, payload: unknown) => {
    const jsonStr = JSON.stringify(payload);
    localStorage.setItem(kunci, jsonStr);
    try {
      await supabase
        .from("pengaturan_aplikasi")
        .upsert([{ kunci, nilai: jsonStr }], { onConflict: "kunci" });
    } catch { }
  };

  const handleUbahTanggalPertemuan = async (
    pertemuanKe: number,
    nilaiBaru: string
  ) => {
    // Jika dikosongkan/dihapus, langsung simpan kosong
    if (!nilaiBaru.trim()) {
      const updated = { ...tanggalPertemuan, [pertemuanKe]: "" };
      setTanggalPertemuan(updated);
      await simpanKePengaturan(kunciPlotting, updated);
      return;
    }

    let teksTampil = nilaiBaru.trim();
    let objekTanggal: Date | null = null;

    // 1. Cek jika format dari kalender (YYYY-MM-DD)
    if (/^\d{4}-\d{2}-\d{2}$/.test(nilaiBaru)) {
      const [thn, bln, tgl] = nilaiBaru.split("-");
      teksTampil = `${tgl}/${bln}/${thn}`;
      objekTanggal = new Date(Number(thn), Number(bln) - 1, Number(tgl));
    }
    // 2. Cek jika diketik manual dengan format DD/MM/YYYY atau DD-MM-YYYY
    else if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/.test(teksTampil)) {
      const [tgl, bln, thn] = teksTampil.split(/[\/\-]/);
      const tglPad = tgl.padStart(2, "0");
      const blnPad = bln.padStart(2, "0");
      teksTampil = `${tglPad}/${blnPad}/${thn}`;
      objekTanggal = new Date(Number(thn), Number(bln) - 1, Number(tgl));
    }

    // Validasi hari jika tanggal berhasil dikenali
    if (objekTanggal && !isNaN(objekTanggal.getTime())) {
      const hariKe = objekTanggal.getDay(); // 0 = Minggu/Ahad, 6 = Sabtu

      // Jika hari Minggu / Ahad -> Tolak dan batal isi
      if (hariKe === 0) {
        alert(
          `Tanggal ${teksTampil} bertepatan dengan hari Minggu/Ahad.\nPengisian tanggal dibatalkan.`
        );
        return;
      }

      // Jika hari Sabtu -> Tampilkan konfirmasi Lanjutkan (OK) / Batal
      if (hariKe === 6) {
        const lanjut = window.confirm(
          `Tanggal ${teksTampil} bertepatan dengan hari Sabtu.\nApakah Anda yakin ingin melanjutkan pengisian tanggal ini?`
        );
        if (!lanjut) return;
      }
    }

    const updated = { ...tanggalPertemuan, [pertemuanKe]: teksTampil };
    setTanggalPertemuan(updated);
    await simpanKePengaturan(kunciPlotting, updated);
  };

  const handleUbahBobot = async (field: keyof BobotNilai, nilaiStr: string) => {
    const angka = Math.max(0, Math.min(100, Number(nilaiStr) || 0));
    const updated = { ...bobot, [field]: angka };
    setBobot(updated);
    await simpanKePengaturan(kunciBobot, updated);
  };

  const handleUbahKktp = async (updated: PengaturanKktp) => {
    setKktp(updated);
    await simpanKePengaturan(kunciKktp, updated);
  };

  const handleUbahNilaiUjian = async (
    siswaId: number,
    jenis: "uts" | "uas",
    nilaiStr: string
  ) => {
    const updated: NilaiUjianSiswa = {
      ...nilaiUjian,
      [siswaId]: {
        ...(nilaiUjian[siswaId] || {}),
        [jenis]: nilaiStr,
      },
    };
    setNilaiUjian(updated);
    await simpanKePengaturan(kunciUjian, updated);
  };

  const siswaTerfilter = daftarSiswa.filter((s) => {
    const cocokKelas = kelasHeader === "Semua" || s.kelas === kelasHeader;
    const kataKunci = cariSiswa.trim().toLowerCase();
    const cocokNama =
      !kataKunci ||
      s.nama.toLowerCase().includes(kataKunci) ||
      (s.nisn && s.nisn.toLowerCase().includes(kataKunci));

    return cocokKelas && cocokNama;
  });

  const kehadiranSesuaiMapel = dataKehadiran.filter(
    (k) => k.idPlotting === idPlottingAktif
  );

  const tugasSesuaiMapel = daftarTugas.filter(
    (t) => t.idPlotting === idPlottingAktif
  );

  const asistensiSesuaiMapel = dataAsistensi.filter(
    (a) => a.idPlotting === idPlottingAktif
  );

  const handleKetikSelPertemuan = async (
    siswaId: number,
    pertemuanKe: number,
    inputHuruf: string
  ) => {
    if (!idPlottingAktif) return;

    const kodeBaru = inputHuruf.trim().toUpperCase();
    if (!["", "H", "S", "I", "A"].includes(kodeBaru)) return;

    const kodePertemuan = formatKodePertemuan(pertemuanKe);
    const cekAda = kehadiranSesuaiMapel.find(
      (k) => k.siswaId === siswaId && k.tanggal === kodePertemuan
    );

    if (!kodeBaru) {
      if (cekAda) {
        setDataKehadiran(dataKehadiran.filter((k) => k.id !== cekAda.id));

        if (!navigator.onLine) {
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "delete",
            kondisi: { id: cekAda.id },
          });
          return;
        }

        const { error } = await supabase
          .from("kehadiran")
          .delete()
          .eq("id", cekAda.id);

        if (error) {
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "delete",
            kondisi: { id: cekAda.id },
          });
        }
      }
    } else {
      const statusBaru = MAP_KODE_KE_STATUS[kodeBaru];
      if (cekAda) {
        if (cekAda.status === statusBaru) return;

        setDataKehadiran(
          dataKehadiran.map((k) =>
            k.id === cekAda.id ? { ...k, status: statusBaru } : k
          )
        );

        if (!navigator.onLine) {
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "update",
            payload: { status: statusBaru },
            kondisi: { id: cekAda.id },
          });
          return;
        }

        const { error } = await supabase
          .from("kehadiran")
          .update({ status: statusBaru })
          .eq("id", cekAda.id);

        if (error) {
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "update",
            payload: { status: statusBaru },
            kondisi: { id: cekAda.id },
          });
        }
      } else {
        const payloadBaru = {
          siswa_id: siswaId,
          tanggal: kodePertemuan,
          status: statusBaru,
          id_plotting: idPlottingAktif,
        };

        if (!navigator.onLine) {
          setDataKehadiran([
            ...dataKehadiran,
            {
              id: Date.now(),
              siswaId,
              tanggal: kodePertemuan,
              status: statusBaru,
              idPlotting: idPlottingAktif,
            },
          ]);
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "insert",
            payload: payloadBaru,
          });
          return;
        }

        const { data, error } = await supabase
          .from("kehadiran")
          .insert([payloadBaru])
          .select()
          .single();

        if (error) {
          setDataKehadiran([
            ...dataKehadiran,
            {
              id: Date.now(),
              siswaId,
              tanggal: kodePertemuan,
              status: statusBaru,
              idPlotting: idPlottingAktif,
            },
          ]);
          tambahAntreanOffline({
            tabel: "kehadiran",
            aksi: "insert",
            payload: payloadBaru,
          });
          return;
        }

        if (data) {
          setDataKehadiran([
            ...dataKehadiran,
            {
              id: data.id,
              siswaId,
              tanggal: kodePertemuan,
              status: statusBaru,
              idPlotting: idPlottingAktif,
            },
          ]);
        }
      }
    }
  };

    const handleEnterSelPertemuan = (
    e: React.KeyboardEvent<HTMLInputElement>,
    indexSiswa: number,
    pertemuanKe: number
  ) => {
    let targetRow = indexSiswa;
    let targetCol = pertemuanKe;

    if (e.key === "Enter" || e.key === "ArrowDown") {
      targetRow = indexSiswa + 1;
    } else if (e.key === "ArrowUp") {
      targetRow = indexSiswa - 1;
    } else if (e.key === "ArrowRight") {
      targetCol = pertemuanKe + 1;
    } else if (e.key === "ArrowLeft") {
      targetCol = pertemuanKe - 1;
    } else {
      return;
    }

    e.preventDefault();
    const targetInput = document.querySelector<HTMLInputElement>(
      `input[data-absen-row="${targetRow}"][data-absen-col="${targetCol}"]`
    );
    if (targetInput) {
      targetInput.focus();
      targetInput.select();
    }
  };

  const handleExportDaftarHadir = () => {
    const headerBaris1: (string | number)[] = [
      "NO",
      "NISN",
      "NAMA SISWA",
      ...DAFTAR_PERTEMUAN.map((p) => tanggalPertemuan[p] || ""),
      "JUMLAH",
      "",
      "",
      "",
    ];

    const headerBaris2: (string | number)[] = [
      "",
      "",
      "",
      ...DAFTAR_PERTEMUAN,
      "H",
      "S",
      "I",
      "A",
    ];

    const dataRows = siswaTerfilter.map((s, idx) => {
      let h = 0,
        sk = 0,
        iz = 0,
        al = 0;

      const selPertemuan = DAFTAR_PERTEMUAN.map((p) => {
        const kodePertemuan = formatKodePertemuan(p);
        const found = kehadiranSesuaiMapel.find(
          (k) => k.siswaId === s.id && k.tanggal === kodePertemuan
        );
        const kode = found ? MAP_STATUS_KE_KODE[found.status] : "";
        if (kode === "H") h++;
        if (kode === "S") sk++;
        if (kode === "I") iz++;
        if (kode === "A") al++;
        return kode;
      });

      return [idx + 1, s.nisn, s.nama, ...selPertemuan, h, sk, iz, al];
    });

    const aoa = [headerBaris1, headerBaris2, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
      { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
      { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
      { s: { r: 0, c: 23 }, e: { r: 0, c: 26 } },
    ];

    ws["!cols"] = [
      { wch: 5 },
      { wch: 15 },
      { wch: 30 },
      ...DAFTAR_PERTEMUAN.map(() => ({ wch: 6 })),
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Daftar_Hadir");
    XLSX.writeFile(wb, `Daftar_Hadir_${namaMapelHeader}_${kelasHeader}.xlsx`);
  };

  if (!idPlottingAktif) {
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-6 text-center shadow-sm">
        <p className="font-semibold text-sm mb-1">
          Pilih Mata Pelajaran dan Kelas Terlebih Dahulu
        </p>
        <p className="text-xs text-amber-700">
          Silakan pilih <strong>Mata Pelajaran</strong> dan{" "}
          <strong>Kelas</strong> spesifik pada dropdown di bagian paling atas
          untuk mengisi atau mengunduh{" "}
          {mode === "kehadiran" ? "Buku Daftar Hadir" : "Rekap Nilai Akhir"}.
        </p>
      </div>
    );
  }

  if (mode === "kehadiran") {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-4 border-b bg-slate-50 rounded-t-xl flex flex-wrap justify-between items-center gap-3">
          <div>
            <span className="font-semibold block">
              Buku Daftar Hadir •{" "}
              <span className="text-blue-700">{namaMapelHeader}</span>{" "}
              <span className="text-slate-500 font-normal">
                ({kelasHeader})
              </span>
            </span>
            <span className="text-xs text-slate-500">
              Isi tanggal di baris atas kolom pertemuan (1–20), lalu klik kotak
              siswa: H (Hadir), S (Sakit), I (Izin), A (Alpa)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleExportDaftarHadir}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded font-medium"
            >
              Download Excel
            </button>
          </div>
        </div>

        {/* Kotak Pencarian Nama Siswa */}
        <div className="px-4 py-2.5 bg-slate-50 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative w-full sm:w-72">
            <input
              type="text"
              value={cariSiswa}
              onChange={(e) => setCariSiswa(e.target.value)}
              placeholder="Cari nama atau NISN siswa..."
              className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {cariSiswa && (
              <button
                type="button"
                onClick={() => setCariSiswa("")}
                title="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Menampilkan <b>{siswaTerfilter.length}</b> siswa
          </span>
        </div>

        <div className="overflow-x-auto relative rounded-b-xl">
          <table className="min-w-max w-full text-[11px] text-center border-collapse">
            <thead className="bg-slate-100 text-slate-700 border-b">
              <tr>
                <th
                  rowSpan={2}
                  className="py-2 px-2 border-r border-b w-9 bg-slate-100 align-middle"
                >
                  NO
                </th>
                <th
                  rowSpan={2}
                  className="hidden sm:table-cell py-2 px-2.5 border-r border-b w-28 bg-slate-100 align-middle"
                >
                  NISN
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-slate-100 py-2 px-2.5 border-r border-b text-left w-36 sm:w-48 max-w-[145px] sm:max-w-[200px] truncate align-middle shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)]"
                >
                  NAMA SISWA
                </th>
                {DAFTAR_PERTEMUAN.map((pertemuan) => {
                  const tglVal = tanggalPertemuan[pertemuan] || "";
                  return (
                    <th
                      key={`tgl-${pertemuan}`}
                      className="p-0.5 border-r border-b w-8 min-w-[32px] h-20 bg-white align-middle relative group"
                      title={`Isi tanggal Pertemuan ke-${pertemuan} (format: dd/mm/yyyy)`}
                    >
                      <div className="flex flex-col items-center justify-center h-full w-full relative">
                        <input
                          type="text"
                          value={tglVal}
                          placeholder="dd/mm/yyyy"
                          onChange={(e) =>
                            handleUbahTanggalPertemuan(
                              pertemuan,
                              e.target.value
                            )
                          }
                          style={{
                            writingMode: "vertical-rl",
                            transform: "rotate(180deg)",
                          }}
                          className="w-6 h-[72px] text-[10px] font-medium text-slate-700 text-center bg-transparent focus:bg-blue-50 focus:outline-none rounded cursor-text placeholder:text-slate-300"
                        />
                        <input
                          type="date"
                          aria-label={`Pilih tanggal pertemuan ${pertemuan}`}
                          onChange={(e) =>
                            handleUbahTanggalPertemuan(
                              pertemuan,
                              e.target.value
                            )
                          }
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-3.5 h-3.5 absolute bottom-0.5 right-0.5 cursor-pointer"
                        />
                      </div>
                    </th>
                  );
                })}
                <th
                  colSpan={4}
                  className="py-1.5 px-1 border-b bg-slate-200/70 font-bold text-slate-800"
                >
                  JUMLAH
                </th>
              </tr>

              <tr>
                {DAFTAR_PERTEMUAN.map((pertemuan) => (
                  <th
                    key={`no-${pertemuan}`}
                    className="py-1.5 px-1 border-r w-8 min-w-[32px] bg-slate-100 font-semibold"
                  >
                    {pertemuan}
                  </th>
                ))}
                <th className="py-1.5 px-1 border-r w-7 min-w-[28px] bg-emerald-50 text-emerald-800">
                  H
                </th>
                <th className="py-1.5 px-1 border-r w-7 min-w-[28px] bg-amber-50 text-amber-800">
                  S
                </th>
                <th className="py-1.5 px-1 border-r w-7 min-w-[28px] bg-blue-50 text-blue-800">
                  I
                </th>
                <th className="py-1.5 px-1 w-7 min-w-[28px] bg-red-50 text-red-800">
                  A
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {siswaTerfilter.map((s, idx) => {
                const absenSiswaIni = kehadiranSesuaiMapel.filter(
                  (k) => k.siswaId === s.id && k.tanggal.startsWith("P-")
                );
                const h = absenSiswaIni.filter(
                  (a) => a.status === "Hadir"
                ).length;
                const sk = absenSiswaIni.filter(
                  (a) => a.status === "Sakit"
                ).length;
                const iz = absenSiswaIni.filter(
                  (a) => a.status === "Izin"
                ).length;
                const al = absenSiswaIni.filter(
                  (a) => a.status === "Alpa"
                ).length;

                return (
                  <tr key={s.id} className="group bg-white hover:bg-slate-50">
                    <td className="py-2 px-2 border-r bg-white group-hover:bg-slate-50">
                      {idx + 1}
                    </td>
                    <td className="hidden sm:table-cell py-2 px-2.5 border-r text-slate-500 bg-white group-hover:bg-slate-50">
                      {s.nisn}
                    </td>
                    <td
                      className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 py-2 px-2.5 border-r text-left font-medium truncate w-36 sm:w-48 max-w-[145px] sm:max-w-[200px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)]"
                      title={s.nama}
                    >
                      {s.nama}
                    </td>
                    {DAFTAR_PERTEMUAN.map((pertemuan) => {
                      const kodePertemuan = formatKodePertemuan(pertemuan);
                      const found = absenSiswaIni.find(
                        (k) => k.tanggal === kodePertemuan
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
                                : "bg-transparent text-slate-700 hover:bg-slate-100";

                      return (
                        <td
                          key={pertemuan}
                          className={`p-0 border-r transition ${warnaSel}`}
                        >
                          
                                                    <input
                            type="text"
                            maxLength={1}
                            data-absen-row={idx}
                            data-absen-col={pertemuan}
                            value={kode}
                            placeholder="-"
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              handleKetikSelPertemuan(
                                s.id,
                                pertemuan,
                                e.target.value
                              )
                            }
                            onKeyDown={(e) =>
                              handleEnterSelPertemuan(e, idx, pertemuan)
                            }
                            className="w-full h-8 text-center uppercase bg-transparent outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 placeholder:text-slate-300"
                          />

                        </td>
                      );
                    })}

                    <td className="py-2 px-1 border-r font-bold text-emerald-700 bg-emerald-50/40">
                      {h}
                    </td>
                    <td className="py-2 px-1 border-r font-bold text-amber-700 bg-amber-50/40">
                      {sk}
                    </td>
                    <td className="py-2 px-1 border-r font-bold text-blue-700 bg-blue-50/40">
                      {iz}
                    </td>
                    <td className="py-2 px-1 font-bold text-red-700 bg-red-50/40">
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

  const jumlahTanggalTerisi = DAFTAR_PERTEMUAN.filter(
    (p) => (tanggalPertemuan[p] || "").trim().length > 0
  ).length;

  const totalBobot =
    Number(bobot.kehadiran) +
    Number(bobot.tugas) +
    Number(bobot.uts) +
    Number(bobot.uas);

  const rekapNilaiSiswa = siswaTerfilter.map((siswa) => {
    // 1. Ambil daftar nomor tugas yang valid & aktif pada mapel ini (nomorTugas)
    const nomorTugasValid = new Set(
      tugasSesuaiMapel.map((t) => Number(t.nomorTugas))
    );

    // 2. Saring asistensi "Tuntas" milik siswa HANYA untuk nomor tugas valid & cegah duplikat per tugasKe
    const mapTugasTuntasUnik = new Map<number, number>();

    asistensiSesuaiMapel.forEach((d) => {
      const noTugas = Number(d.tugasKe);
      if (
        d.siswaId === siswa.id &&
        d.status === "Tuntas" &&
        nomorTugasValid.has(noTugas)
      ) {
        const nilaiSebelumnya = mapTugasTuntasUnik.get(noTugas) ?? 0;
        const nilaiBaru = Number(d.nilaiAngka || 0);
        if (nilaiBaru >= nilaiSebelumnya) {
          mapTugasTuntasUnik.set(noTugas, nilaiBaru);
        }
      }
    });

    // 3. Hitung jumlah tuntas & rata-rata dari tugas unik yang valid
    const jumlahTuntas = mapTugasTuntasUnik.size;
    const totalNilaiTugas = Array.from(mapTugasTuntasUnik.values()).reduce(
      (acc, val) => acc + val,
      0
    );

    const totalTugas = tugasSesuaiMapel.length;
    const nilaiTugas =
      totalTugas > 0
        ? Math.min(100, Math.round((totalNilaiTugas / totalTugas) * 10) / 10)
        : 0;

        const absenSiswa = kehadiranSesuaiMapel.filter(
      (k) => k.siswaId === siswa.id && k.tanggal.startsWith("P-")
    );
    const jmlHadir = absenSiswa.filter((k) => k.status === "Hadir").length;
    const jmlSakit = absenSiswa.filter((k) => k.status === "Sakit").length;
    const jmlIzin = absenSiswa.filter((k) => k.status === "Izin").length;
    const jmlAlpa = absenSiswa.filter((k) => k.status === "Alpa").length;

    const pH = Number(bobot.persenHadir ?? 90);
    const pS = Number(bobot.persenSakit ?? 5);
    const pI = Number(bobot.persenIzin ?? 3.5);
    const pA = Number(bobot.persenAlpa ?? 1.5);

    const totalPoinKehadiran =
      jmlHadir * pH + jmlSakit * pS + jmlIzin * pI + jmlAlpa * pA;

    const nilaiKehadiran =
      jumlahTanggalTerisi > 0
        ? Math.min(
            100,
            Math.round((totalPoinKehadiran / jumlahTanggalTerisi) * 10) / 10
          )
        : 0;

    const utsStr = nilaiUjian[siswa.id]?.uts ?? "";
    const uasStr = nilaiUjian[siswa.id]?.uas ?? "";
    const nilaiUts = utsStr !== "" ? Number(utsStr) || 0 : 0;
    const nilaiUas = uasStr !== "" ? Number(uasStr) || 0 : 0;

    const skorAkhirMentah =
      (nilaiKehadiran * Number(bobot.kehadiran)) / 100 +
      (nilaiTugas * Number(bobot.tugas)) / 100 +
      (nilaiUts * Number(bobot.uts)) / 100 +
      (nilaiUas * Number(bobot.uas)) / 100;

    const skorAkhir = Math.round(skorAkhirMentah * 100) / 100;
    const isTercapai = skorAkhir >= Number(kktp.batasMinimal || 0);
    const statusKktp = isTercapai
      ? kktp.labelKetercapaian
      : `Belum ${kktp.labelKetercapaian}`;

    return {
      ...siswa,
      jumlahTuntas,
      totalTugas,
      jmlHadir,
      nilaiKehadiran,
      nilaiTugas,
      utsStr,
      uasStr,
      nilaiUts,
      nilaiUas,
      skorAkhir,
      isTercapai,
      statusKktp,
    };
  });

  const handleExportNilai = () => {
    const dataExcel = rekapNilaiSiswa.map((r, i) => ({
      No: i + 1,
      NISN: r.nisn,
      "Nama Siswa": r.nama,
      Kelas: r.kelas,
      Kehadiran: r.nilaiKehadiran,
      "Rata-rata Tugas": r.nilaiTugas,
      UTS: r.utsStr !== "" ? r.nilaiUts : 0,
      UAS: r.uasStr !== "" ? r.nilaiUas : 0,
      "Skor Akhir": r.skorAkhir,
      Predikat: hitungPredikatNilai(r.skorAkhir),
      [`Keterangan (KKTP ${kktp.batasMinimal})`]: r.statusKktp,
    }));
    const ws = XLSX.utils.json_to_sheet(dataExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Nilai_Akhir");
    XLSX.writeFile(wb, `Rekap_Nilai_${namaMapelHeader}_${kelasHeader}.xlsx`);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      <div className="p-4 border-b bg-slate-50 rounded-t-xl space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <span className="font-semibold block">
              Rekap Nilai Akhir Siswa •{" "}
              <span className="text-blue-700">{namaMapelHeader}</span>{" "}
              <span className="text-slate-500 font-normal">
                ({kelasHeader})
              </span>
            </span>
            <span className="text-xs text-slate-500">
              Pertemuan terlaksana tercatat:{" "}
              <strong>{jumlahTanggalTerisi} pertemuan</strong> (berdasarkan
              tanggal terisi di Daftar Hadir)
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportNilai}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded font-medium text-xs"
          >
            Download Excel Nilai Akhir
          </button>
        </div>

                {/* PENGATURAN BOBOT PERSENTASE PENILAIAN */}
        <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-700">
              Bobot Penilaian (%):
            </span>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">Kehadiran</span>
              <input
                type="number"
                min={0}
                max={100}
                value={bobot.kehadiran}
                onChange={(e) => handleUbahBobot("kehadiran", e.target.value)}
                className="w-14 border rounded px-1.5 py-1 text-center font-semibold"
              />
              <span>%</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">Tugas</span>
              <input
                type="number"
                min={0}
                max={100}
                value={bobot.tugas}
                onChange={(e) => handleUbahBobot("tugas", e.target.value)}
                className="w-14 border rounded px-1.5 py-1 text-center font-semibold"
              />
              <span>%</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">UTS</span>
              <input
                type="number"
                min={0}
                max={100}
                value={bobot.uts}
                onChange={(e) => handleUbahBobot("uts", e.target.value)}
                className="w-14 border rounded px-1.5 py-1 text-center font-semibold"
              />
              <span>%</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">UAS</span>
              <input
                type="number"
                min={0}
                max={100}
                value={bobot.uas}
                onChange={(e) => handleUbahBobot("uas", e.target.value)}
                className="w-14 border rounded px-1.5 py-1 text-center font-semibold"
              />
              <span>%</span>
            </label>
            <span
              className={`ml-auto px-2.5 py-1 rounded font-semibold ${
                totalBobot === 100
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              Total Bobot: {totalBobot}% {totalBobot !== 100 && "(Harus 100%)"}
            </span>
          </div>

          {/* SUB-PENGATURAN PERSENTASE H, S, I, A */}
          {(() => {
            const pH = Number(bobot.persenHadir ?? 90);
            const pS = Number(bobot.persenSakit ?? 5);
            const pI = Number(bobot.persenIzin ?? 3.5);
            const pA = Number(bobot.persenAlpa ?? 1.5);
            const totalHsia = Math.round((pH + pS + pI + pA) * 100) / 100;

            return (
              <div className="bg-blue-100/80 border border-slate-200/80 rounded-md px-3 py-2 flex flex-wrap items-center gap-3 italic">
                <span className="font-medium text-slate-600">
                  Persentase Kehadiran (HSIA):
                </span>
                <label className="flex items-center gap-1">
                  <span className="text-emerald-700 font-medium">~ Hadir:</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={bobot.persenHadir ?? 90}
                    onChange={(e) =>
                      handleUbahBobot("persenHadir", e.target.value)
                    }
                    className="w-14 border rounded px-1.5 py-1 text-center font-semibold text-emerald-800 bg-emerald-50/40"
                  />
                  <span>%</span>
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-amber-700 font-medium">~ Sakit:</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={bobot.persenSakit ?? 5}
                    onChange={(e) =>
                      handleUbahBobot("persenSakit", e.target.value)
                    }
                    className="w-14 border rounded px-1.5 py-1 text-center font-semibold text-amber-800 bg-amber-50/40"
                  />
                  <span>%</span>
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-blue-700 font-medium">~ Izin:</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={bobot.persenIzin ?? 3.5}
                    onChange={(e) =>
                      handleUbahBobot("persenIzin", e.target.value)
                    }
                    className="w-14 border rounded px-1.5 py-1 text-center font-semibold text-blue-800 bg-blue-50/40"
                  />
                  <span>%</span>
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-rose-700 font-medium">~ Alpa:</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={bobot.persenAlpa ?? 1.5}
                    onChange={(e) =>
                      handleUbahBobot("persenAlpa", e.target.value)
                    }
                    className="w-14 border rounded px-1.5 py-1 text-center font-semibold text-rose-800 bg-rose-50/40"
                  />
                  <span>%</span>
                </label>

                <span
                  className={`ml-auto px-2.5 py-1 rounded text-[11px] font-semibold ${
                    totalHsia === 100
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  Total H, S, I, A: {totalHsia}%{" "}
                  {totalHsia !== 100 && "(Total H, S, I, A adalah 100%)"}
                </span>
              </div>
            );
          })()}
        </div>

        {/* PENGATURAN KKTP & ISTILAH KETERCAPAIAN */}
        <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-700">
            Kriteria Ketuntasan (KKTP):
          </span>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-600">Nilai Minimal</span>
            <input
              type="number"
              min={0}
              max={100}
              value={kktp.batasMinimal}
              onChange={(e) =>
                handleUbahKktp({
                  ...kktp,
                  batasMinimal: Math.max(
                    0,
                    Math.min(100, Number(e.target.value) || 0)
                  ),
                })
              }
              className="w-16 border rounded px-2 py-1 text-center font-bold text-blue-700"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span className="text-slate-600">Istilah Ketercapaian</span>
            <select
              value={kktp.labelKetercapaian}
              onChange={(e) =>
                handleUbahKktp({
                  ...kktp,
                  labelKetercapaian: e.target.value as
                    | "Tuntas"
                    | "Kompeten"
                    | "Mampu",
                })
              }
              className="border rounded px-2.5 py-1 bg-slate-50 font-semibold text-slate-800"
            >
              <option value="Tuntas">Tuntas</option>
              <option value="Kompeten">Kompeten</option>
              <option value="Mampu">Mampu</option>
            </select>
          </label>

          <span className="text-[11px] text-slate-500">
            Status otomatis:{" "}
            <strong className="text-emerald-700">
              {kktp.labelKetercapaian}
            </strong>{" "}
            /{" "}
            <strong className="text-rose-700">
              Belum {kktp.labelKetercapaian}
            </strong>
          </span>
        </div>
      </div>

      {/* Kotak Pencarian Nama Siswa */}
      <div className="px-4 py-2.5 bg-slate-50 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative w-full sm:w-72">
          <input
            type="text"
            value={cariSiswa}
            onChange={(e) => setCariSiswa(e.target.value)}
            placeholder="Cari nama atau NISN siswa..."
            className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {cariSiswa && (
            <button
              type="button"
              onClick={() => setCariSiswa("")}
              title="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>
        <span className="text-[11px] text-slate-500">
          Menampilkan <b>{siswaTerfilter.length}</b> siswa
        </span>
      </div>

      <div className="overflow-x-auto relative rounded-b-xl">
        <table className="min-w-max w-full text-xs sm:text-sm text-left">
          <thead className="bg-slate-50 border-b text-slate-600">
            <tr>
              <th className="hidden sm:table-cell p-3 bg-slate-50">No</th>
              <th className="hidden md:table-cell p-3 bg-slate-50">NISN</th>
              <th className="sticky left-0 z-20 bg-slate-50 p-3 max-w-[150px] sm:max-w-none truncate shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)]">
                Nama Siswa
              </th>
              <th className="p-3 text-center">
                Kehadiran
                <span className="block text-[10px] font-normal text-slate-400">
                  ({bobot.kehadiran}%)
                </span>
              </th>
              <th className="p-3 text-center">
                Rata-rata Tugas
                <span className="block text-[10px] font-normal text-slate-400">
                  ({bobot.tugas}%)
                </span>
              </th>
              <th className="p-3 text-center w-24">
                UTS
                <span className="block text-[10px] font-normal text-slate-400">
                  ({bobot.uts}%)
                </span>
              </th>
              <th className="p-3 text-center w-24">
                UAS
                <span className="block text-[10px] font-normal text-slate-400">
                  ({bobot.uas}%)
                </span>
              </th>
              <th className="p-3 text-center bg-emerald-50/60 text-emerald-900">
                Nilai Akhir (Angka)
              </th>
              <th className="p-3 text-center bg-emerald-50/60 text-indigo-900">
                Nilai Akhir (Huruf)
              </th>
              <th className="p-3 text-center">Keterangan</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {rekapNilaiSiswa.map((r, idx) => (
              <tr key={r.id} className="group bg-white hover:bg-slate-50">
                <td className="hidden sm:table-cell p-3">{idx + 1}</td>
                <td className="hidden md:table-cell p-3 text-slate-500">
                  {r.nisn}
                </td>
                <td
                  className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 p-3 font-medium max-w-[150px] sm:max-w-none truncate shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)]"
                  title={r.nama}
                >
                  {r.nama}
                </td>
                <td className="p-3 text-center">
                  <div className="font-semibold text-slate-800">
                    {r.nilaiKehadiran}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {r.jmlHadir}/{jumlahTanggalTerisi} hadir
                  </div>
                </td>
                <td className="p-3 text-center">
                  <div className="font-semibold text-slate-800">
                    {r.nilaiTugas}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {r.jumlahTuntas}/{r.totalTugas} tugas
                  </div>
                </td>
                <td className="p-2 text-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="0"
                    value={r.utsStr}
                    onChange={(e) =>
                      handleUbahNilaiUjian(r.id, "uts", e.target.value)
                    }
                    className="w-16 border rounded px-2 py-1 text-center text-xs font-medium focus:border-blue-500 focus:outline-none bg-white"
                  />
                </td>
                <td className="p-2 text-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="0"
                    value={r.uasStr}
                    onChange={(e) =>
                      handleUbahNilaiUjian(r.id, "uas", e.target.value)
                    }
                    className="w-16 border rounded px-2 py-1 text-center text-xs font-medium focus:border-blue-500 focus:outline-none bg-white"
                  />
                </td>
                <td className="p-3 text-center font-bold text-emerald-800 bg-emerald-50/40">
                  {r.skorAkhir}
                </td>
                <td className="p-3 text-center font-bold text-indigo-700 bg-emerald-50/40">
                  {hitungPredikatNilai(r.skorAkhir)}
                </td>

                <td className="p-3 text-center">
                  <span
                    className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${r.isTercapai
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                      }`}
                  >
                    {r.statusKktp}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
