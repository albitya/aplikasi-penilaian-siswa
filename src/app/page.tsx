"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "./supabase";
import { Siswa, Penugasan, LogAsistensi, Kehadiran } from "./types";
import DeviceSiswa from "./DeviceSiswa";
import HalamanGuru from "./guru/page";

export default function HalamanUtama() {
  const [isDomainGuru, setIsDomainGuru] = useState(false);
  const [cekDomainSelesai, setCekDomainSelesai] = useState(false);

  const [loading, setLoading] = useState(true);
  const [daftarSiswa, setDaftarSiswa] = useState<Siswa[]>([]);
  const [daftarTugas, setDaftarTugas] = useState<Penugasan[]>([]);
  const [dataAsistensi, setDataAsistensi] = useState<LogAsistensi[]>([]);
  const [dataKehadiran, setDataKehadiran] = useState<Kehadiran[]>([]);

  useEffect(() => {
    if (window.location.hostname.includes("guru")) {
      setIsDomainGuru(true);
    }
    setCekDomainSelesai(true);
  }, []);

  const ambilData = useCallback(async (tampilkanLoading = false) => {
    if (tampilkanLoading) setLoading(true);
    const [resSiswa, resTugas, resAsistensi, resKehadiran] = await Promise.all([
      supabase
        .from("siswa")
        .select("*")
        .order("nama", { ascending: true })
        .range(0, 4999),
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

    if (resSiswa.data) setDaftarSiswa(resSiswa.data);

    if (resTugas.data) {
      setDaftarTugas(
        resTugas.data.map((t) => ({
          id: t.id,
          nomorTugas: t.nomor_tugas,
          materi: t.materi,
          uraian: t.uraian || undefined,
          idPlotting: t.id_plotting || null,
          fileUrl: t.file_url || undefined,
          namaFile: t.nama_file || undefined,
          linkUrl: t.link_url || undefined,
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
    if (!cekDomainSelesai || isDomainGuru) return;

    ambilData(true);

    const channel = supabase
      .channel("realtime-siswa")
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "penugasan" },
        () => ambilData(false)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "plotting_mengajar" },
        () => ambilData(false)
      )
      .subscribe();

    const interval = setInterval(() => ambilData(false), 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [cekDomainSelesai, isDomainGuru, ambilData]);

  const handleAjukan = async (pengajuanBaru: LogAsistensi) => {
    const { data, error } = await supabase
      .from("log_asistensi")
      .insert([
        {
          file_tugas_url: pengajuanBaru.fileTugasUrl || null,
          link_tugas_eksternal: pengajuanBaru.linkTugasEksternal || null,
          nama_file_asli: pengajuanBaru.namaFileAsli || null,
          siswa_id: pengajuanBaru.siswaId,
          nama_siswa: pengajuanBaru.namaSiswa,
          kelas: pengajuanBaru.kelas,
          tugas_ke: pengajuanBaru.tugasKe,
          materi: pengajuanBaru.materi,
          tgl_pengajuan: pengajuanBaru.tglPengajuan,
          tgl_periksa: "-",
          respon_guru: "Menunggu Respon",
          status: "-",
          nilai_huruf: "-",
          nilai_angka: "-",
          catatan_guru: "-",
          id_plotting: pengajuanBaru.idPlotting || null,
        },
      ])
      .select()
      .single();

    if (error) {
      alert("Gagal mengirim pengajuan ke database: " + error.message);
      return;
    }

    if (data) {
      await ambilData(false);
    }
  };

  if (!cekDomainSelesai) return null;

  if (isDomainGuru) {
    return <HalamanGuru />;
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto">
        {loading ? (
          <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center text-sm text-slate-500">
            Memuat data aplikasi SiMonAS...
          </div>
        ) : (
          <DeviceSiswa
            daftarSiswa={daftarSiswa}
            daftarTugas={daftarTugas}
            dataAsistensi={dataAsistensi}
            dataKehadiran={dataKehadiran}
            onAjukan={handleAjukan}
          />
        )}
      </div>
    </main>
  );
}
