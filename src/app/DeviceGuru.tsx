"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { supabase } from "./supabase";
import {
  Siswa,
  Penugasan,
  LogAsistensi,
  Kehadiran,
  KONVERSI_NILAI,
  TahunPelajaran,
  PlottingMengajar,
  DataGuru,
} from "./types";
import TabKehadiranNilai from "./TabKehadiranNilai";
import TabPengaturanAkademik from "./TabPengaturanAkademik";
import {
  ambilAntreanOffline,
  prosesAntreanOffline,
  tambahAntreanOffline,
} from "./offlineSync";
type Props = {
  guruAktif: DataGuru;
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
const hitungPredikatDariInterval = (
  nilaiAngka: string | number,
  interval?: {
    A: { min: number; max: number };
    B: { min: number; max: number };
    C: { min: number; max: number };
    D: { min: number; max: number };
  }
) => {
  const standar = interval || {
    A: { min: 90, max: 100 },
    B: { min: 80, max: 89 },
    C: { min: 70, max: 79 },
    D: { min: 0, max: 69 },
  };
  const angka = Number(nilaiAngka);
  if (nilaiAngka === "-" || nilaiAngka === "" || isNaN(angka)) return "-";
  if (angka >= standar.A.min && angka <= standar.A.max) return "A";
  if (angka >= standar.B.min && angka <= standar.B.max) return "B";
  if (angka >= standar.C.min && angka <= standar.C.max) return "C";
  if (angka >= standar.D.min && angka <= standar.D.max) return "D";
  return "-";
};
export default function DeviceGuru({
  guruAktif,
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
    | "histori_responsi"
    | "kehadiran"
    | "nilai_akhir"
    | "siswa"
    | "penugasan"
    | "akademik"
  >("akademik");
  // --- STATE AKADEMIK (TAHUN PELAJARAN, MAPEL, KELAS) ---
  const [listTp, setListTp] = useState<TahunPelajaran[]>([]);
  const [tpTerpilih, setTpTerpilih] = useState<TahunPelajaran | null>(null);
  const [daftarSemuaGuru, setDaftarSemuaGuru] = useState<DataGuru[]>([]);
  const [guruDipantauId, setGuruDipantauId] = useState<string>(guruAktif.id);
  const [listPlotting, setListPlotting] = useState<PlottingMengajar[]>([]);
  const [mapelTerpilih, setMapelTerpilih] = useState<string>("Semua");
  const [kelasPlottingTerpilih, setKelasPlottingTerpilih] = useState<string>("Semua");
  const [filterKelasTuntas, setFilterKelasTuntas] = useState("Semua");
  const [filterSiswaTuntas, setFilterSiswaTuntas] = useState("Semua");
  const [cariSiswaTuntas, setCariSiswaTuntas] = useState("");
  const [filterKelasDb, setFilterKelasDb] = useState<string>("");
  const [halamanSiswa, setHalamanSiswa] = useState(1);
  const JUMLAH_PER_HALAMAN = 40;
  const [namaSiswaBaru, setNamaSiswaBaru] = useState("");
  const [nisnBaru, setNisnBaru] = useState("");
  const [kelasSiswaBaru, setKelasSiswaBaru] = useState("");
  const [nomorTugasBaru, setNomorTugasBaru] = useState<string>("");
  const [materiTugasBaru, setMateriTugasBaru] = useState("");
  const [modeLampiranTugas, setModeLampiranTugas] = useState<"none" | "file" | "link">("none");
  const [fileLampiranTugas, setFileLampiranTugas] = useState<File | null>(null);
  const [uraianTugasBaru, setUraianTugasBaru] = useState("");
  const [daftarLinkTugas, setDaftarLinkTugas] = useState<{ label: string; url: string }[]>([
    { label: "", url: "" },
  ]);
  const [sedangUploadTugas, setSedangUploadTugas] = useState(false);

  const parseDaftarLink = (raw?: string): { label: string; url: string }[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((item) => item?.url);
    } catch { }
    return [{ label: "Buka Tautan Materi", url: raw }];
  };

  const [editNomorTugas, setEditNomorTugas] = useState<number | null>(null);
  const [editMateriTugas, setEditMateriTugas] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [statusGuru, setStatusGuru] = useState<"Belum Tuntas" | "Tuntas">(
    "Tuntas"
  );
  const [nilaiHurufInput, setNilaiHurufInput] = useState("A");
  const [nilaiAngkaInput, setNilaiAngkaInput] = useState<number>(90);
  const [catatanInput, setCatatanInput] = useState("");
  // Ambil Data Tahun Pelajaran & Plotting (Admin bisa pantau semua guru)
  const loadDataAkademik = async (
    idTpTarget?: string,
    targetGuruId: string = guruDipantauId
  ) => {
    const cacheAkademikKey = `simonas_cache_akademik_${guruAktif.id}`;

    // 1. Selalu baca cache lokal terlebih dahulu agar langsung tampil (baik online maupun offline)
    let tpDariCache: TahunPelajaran[] = [];
    let plotDariCache: PlottingMengajar[] = [];
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(cacheAkademikKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          tpDariCache = parsed.listTp || [];
          plotDariCache = parsed.listPlotting || [];
          if (tpDariCache.length > 0) {
            setListTp(tpDariCache);
            if (parsed.daftarSemuaGuru) setDaftarSemuaGuru(parsed.daftarSemuaGuru);
            const aktifCache =
              tpDariCache.find((t) => t.id === idTpTarget) ||
              tpDariCache.find((t) => t.is_active) ||
              tpDariCache[0] ||
              null;
            setTpTerpilih(aktifCache);
            setListPlotting(
              aktifCache
                ? plotDariCache.filter((p) => p.id_tp === aktifCache.id)
                : plotDariCache
            );
          }
        }
      } catch { }
    }

    if (typeof window !== "undefined" && !navigator.onLine) {
      return;
    }

    // 2. Jika online, ambil data segar dari Supabase
    try {
      let listGuruTerbaru: DataGuru[] = [];
      if (guruAktif.is_admin) {
        let queryG = supabase
          .from("data_guru")
          .select("*")
          .order("nama_guru", { ascending: true });

        if (guruAktif.sekolah_id) {
          queryG = queryG.eq("sekolah_id", guruAktif.sekolah_id);
        }

        const { data: listG } = await queryG;
        if (listG) {
          listGuruTerbaru = listG;
          setDaftarSemuaGuru(listG);
        }
      }

      let queryTp = supabase
        .from("tahun_pelajaran")
        .select("*")
        .order("created_at", { ascending: false });

      if (guruAktif.sekolah_id) {
        queryTp = queryTp.eq("sekolah_id", guruAktif.sekolah_id);
      }

      const { data: dataTp, error: errTp } = await queryTp;

      // Jika gagal koneksi ke Supabase, pertahankan data cache yang sudah tampil
      if (errTp || !dataTp) return;

      if (dataTp.length > 0) {
        setListTp(dataTp);
        const aktif =
          dataTp.find((t) => t.id === idTpTarget) ||
          dataTp.find((t) => t.is_active) ||
          dataTp[0];
        setTpTerpilih(aktif);

        let queryPlot = supabase
          .from("plotting_mengajar")
          .select("*, data_guru(nama_guru)")
          .eq("id_tp", aktif.id)
          .order("nama_mapel", { ascending: true });

        if (!guruAktif.is_admin) {
          queryPlot = queryPlot.eq("id_guru", guruAktif.id);
        } else if (targetGuruId !== "SEMUA") {
          queryPlot = queryPlot.eq("id_guru", targetGuruId);
        }

        const { data: dataPlot } = await queryPlot;
        const plotFinal = dataPlot || [];
        setListPlotting(plotFinal);

        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(
              cacheAkademikKey,
              JSON.stringify({
                listTp: dataTp,
                listPlotting: plotFinal,
                daftarSemuaGuru: listGuruTerbaru,
              })
            );
          } catch { }
        }
      }
    } catch {
      // Abaikan error jaringan agar data cache tetap tampil
    }
  };

  useEffect(() => {
    setGuruDipantauId(guruAktif.id);
    loadDataAkademik(undefined, guruAktif.id);
  }, [guruAktif.id]);

  // Daftar Mapel unik pada Tahun Pelajaran terpilih
  const daftarMapelUnik = Array.from(
    new Set(listPlotting.map((p) => p.nama_mapel))
  ).sort();

  // Daftar Kelas yang terikat pada Mapel terpilih
  const daftarKelasByMapel = Array.from(
    new Set(
      listPlotting
        .filter(
          (p) => mapelTerpilih === "Semua" || p.nama_mapel === mapelTerpilih
        )
        .map((p) => p.nama_kelas)
    )
  ).sort();

  // Semua ID Plotting milik guru ini
  const semuaIdsMilikGuru = listPlotting.map((p) => p.id);

  // Semua ID Plotting yang cocok dengan Mapel & Kelas yang dipilih di header
  const idsPlottingTerfilter = listPlotting
    .filter(
      (p) =>
        (mapelTerpilih === "Semua" || p.nama_mapel === mapelTerpilih) &&
        (kelasPlottingTerpilih === "Semua" ||
          p.nama_kelas === kelasPlottingTerpilih)
    )
    .map((p) => p.id);

  // Filter Penugasan & Asistensi khusus milik guru ini & mapel terpilih
  const tugasTerfilterMapel = daftarTugas.filter((t) =>
    t.idPlotting
      ? mapelTerpilih === "Semua"
        ? semuaIdsMilikGuru.includes(t.idPlotting)
        : idsPlottingTerfilter.includes(t.idPlotting)
      : false
  );

  const asistensiTerfilterMapel = dataAsistensi.filter((a) =>
    a.idPlotting
      ? mapelTerpilih === "Semua"
        ? semuaIdsMilikGuru.includes(a.idPlotting)
        : idsPlottingTerfilter.includes(a.idPlotting)
      : false
  );

  // === STATE & LOGIKA TAB HISTORI RESPONSI ===
  const [selectedLogIds, setSelectedLogIds] = useState<number[]>([]);
  const [filterLogSearch, setFilterLogSearch] = useState("");
  const [filterLogTugas, setFilterLogTugas] = useState("SEMUA");
  const [filterLogStatus, setFilterLogStatus] = useState("SEMUA");
  const [pageLogHistori, setPageLogHistori] = useState(1);
  const [isDeletingLog, setIsDeletingLog] = useState(false);

  const LOG_PER_PAGE = 10;

  // 1. Ambil semua log yang sudah direspon sesuai filter mapel/kelas aktif
  const semuaLogHistori = asistensiTerfilterMapel.filter(
    (d) => d.responGuru === "Sudah Direspon"
  );

  // 2. Daftar pilihan tugas unik untuk dropdown filter
  const opsiFilterTugasLog = Array.from(
    new Set(semuaLogHistori.map((d) => `Tugas ${d.tugasKe}: ${d.materi}`))
  );

  // 3. Terapkan pencarian nama/catatan, filter tugas, dan filter keputusan
  const logHistoriTerfilter = semuaLogHistori.filter((item) => {
    const cocokCari =
      item.namaSiswa?.toLowerCase().includes(filterLogSearch.toLowerCase()) ||
      item.catatanGuru?.toLowerCase().includes(filterLogSearch.toLowerCase());
    const labelTugas = `Tugas ${item.tugasKe}: ${item.materi}`;
    const cocokTugas = filterLogTugas === "SEMUA" || labelTugas === filterLogTugas;
    const cocokStatus =
      filterLogStatus === "SEMUA" || item.status === filterLogStatus;
    return cocokCari && cocokTugas && cocokStatus;
  });

  // 4. Hitung paginasi (10 log per halaman)
  const totalHalamanLog = Math.max(
    1,
    Math.ceil(logHistoriTerfilter.length / LOG_PER_PAGE)
  );
  const halamanLogAktif = Math.min(pageLogHistori, totalHalamanLog);
  const indexAwalLog = (halamanLogAktif - 1) * LOG_PER_PAGE;
  const logHistoriTampil = logHistoriTerfilter.slice(
    indexAwalLog,
    indexAwalLog + LOG_PER_PAGE
  );

  // 5. Cek apakah semua baris di halaman aktif sedang tercentang
  const semuaDiHalamanTercentang =
    logHistoriTampil.length > 0 &&
    logHistoriTampil.every((item) => selectedLogIds.includes(item.id));

  const togglePilihSatuLog = (id: number) => {
    setSelectedLogIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const togglePilihSemuaHalaman = () => {
    const idsHalamanIni = logHistoriTampil.map((item) => item.id);
    if (semuaDiHalamanTercentang) {
      setSelectedLogIds((prev) =>
        prev.filter((id) => !idsHalamanIni.includes(id))
      );
    } else {
      setSelectedLogIds((prev) => Array.from(new Set([...prev, ...idsHalamanIni])));
    }
  };

  // 6. Hapus log yang dicentang
  const handleHapusLogTerpilih = async () => {
    if (selectedLogIds.length === 0) return;
    const konfirmasi = window.confirm(
      `Yakin ingin menghapus ${selectedLogIds.length} log responsi yang dicentang? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!konfirmasi) return;

    setIsDeletingLog(true);
    try {
      const { error } = await supabase
        .from("log_asistensi")
        .delete()
        .in("id", selectedLogIds);

      if (error) throw error;

      setSelectedLogIds([]);
      alert("Log terpilih berhasil dihapus.");
      // Panggil fungsi refresh data Anda di sini (misal: fetchAsistensi() atau window.location.reload())
    } catch (err: any) {
      alert("Gagal menghapus log: " + err.message);
    } finally {
      setIsDeletingLog(false);
    }
  };

  // 7. Reset semua log pada filter aktif
  const handleResetSemuaLog = async () => {
    if (semuaLogHistori.length === 0) return;
    const konfirmasi = window.confirm(
      `PERINGATAN: Anda akan menghapus SELURUH (${semuaLogHistori.length}) riwayat log responsi pada mata pelajaran/kelas ini.\n\nLanjutkan reset log?`
    );
    if (!konfirmasi) return;

    setIsDeletingLog(true);
    try {
      const semuaIds = semuaLogHistori.map((item) => item.id);
      const { error } = await supabase
        .from("log_asistensi")
        .delete()
        .in("id", semuaIds);

      if (error) throw error;

      setSelectedLogIds([]);
      setPageLogHistori(1);
      alert("Seluruh log responsi berhasil di-reset.");
      // Panggil fungsi refresh data Anda di sini
    } catch (err: any) {
      alert("Gagal mereset log: " + err.message);
    } finally {
      setIsDeletingLog(false);
    }
  };

  // Objek plotting aktif (jika Mapel & Kelas spesifik sudah dipilih)
  const plottingAktifSaatIni = listPlotting.find(
    (p) =>
      p.nama_mapel === mapelTerpilih && p.nama_kelas === kelasPlottingTerpilih
  );

  // Aktifkan Sesi Live HP Siswa langsung dari Header
  const handleAktifkanSesiHeader = async () => {
    if (!tpTerpilih || !plottingAktifSaatIni) return;
    await supabase
      .from("plotting_mengajar")
      .update({ is_sesi_aktif: false })
      .eq("id_tp", tpTerpilih.id)
      .eq("nama_kelas", plottingAktifSaatIni.nama_kelas);

    await supabase
      .from("plotting_mengajar")
      .update({ is_sesi_aktif: true })
      .eq("id", plottingAktifSaatIni.id);

    await loadDataAkademik(tpTerpilih.id);
    alert(
      `Sesi LIVE diaktifkan! Siswa kelas ${plottingAktifSaatIni.nama_kelas} otomatis masuk ke mapel ${plottingAktifSaatIni.nama_mapel}.`
    );
  };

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

    const nisnClean = nisnBaru.trim();
    const namaClean = namaSiswaBaru.trim().toUpperCase();
    const kelasClean = kelasSiswaBaru.trim();

    // Wajib sertakan sekolah_id agar terbaca oleh query halaman guru
    const payloadSiswa: Record<string, any> = {
      nisn: nisnClean,
      nama: namaClean,
      kelas: kelasClean,
    };
    if (guruAktif.sekolah_id) {
      payloadSiswa.sekolah_id = guruAktif.sekolah_id;
    }

    // 1. JIKA SEDANG OFFLINE: Masukkan ke antrean offlineSync.ts
    if (!navigator.onLine) {
      tambahAntreanOffline({
        tabel: "siswa",
        aksi: "upsert",
        payload: [payloadSiswa],
        opsi: { onConflict: "nisn" },
      });

      tambahAntreanOffline({
        tabel: "master_siswa",
        aksi: "upsert",
        payload: [{ nisn: nisnClean, nama_siswa: namaClean }],
        opsi: { onConflict: "nisn" },
      });

      if (tpTerpilih) {
        tambahAntreanOffline({
          tabel: "rombel_siswa",
          aksi: "upsert",
          payload: [
            { nisn: nisnClean, id_tp: tpTerpilih.id, nama_kelas: kelasClean },
          ],
          opsi: { onConflict: "nisn,id_tp" },
        });
      }

      const siswaSementara = {
        id: `temp-${Date.now()}`,
        ...payloadSiswa,
      };
      setDaftarSiswa([...daftarSiswa, siswaSementara as any]);
      setFilterKelasDb(kelasClean);
      setHalamanSiswa(1);
      setNamaSiswaBaru("");
      setNisnBaru("");
      setKelasSiswaBaru("");
      alert("Offline: Data siswa masuk antrean dan akan otomatis terkirim saat online.");
      return;
    }

    // 2. JIKA SEDANG ONLINE: Simpan langsung ke Supabase beserta sekolah_id
    const { data, error } = await supabase
      .from("siswa")
      .upsert([payloadSiswa], { onConflict: "nisn" })
      .select();

    if (error) {
      alert("Gagal menyimpan siswa: " + error.message);
      return;
    }

    await supabase
      .from("master_siswa")
      .upsert([{ nisn: nisnClean, nama_siswa: namaClean }], {
        onConflict: "nisn",
      });

    if (tpTerpilih) {
      await supabase
        .from("rombel_siswa")
        .upsert(
          [{ nisn: nisnClean, id_tp: tpTerpilih.id, nama_kelas: kelasClean }],
          { onConflict: "nisn,id_tp" }
        );
    }

    if (data && data.length > 0) {
      setDaftarSiswa((prev) => {
        const sudahAda = prev.some((s) => s.nisn === nisnClean);
        return sudahAda
          ? prev.map((s) => (s.nisn === nisnClean ? data[0] : s))
          : [...prev, data[0]];
      });
      setFilterKelasDb(kelasClean);
      setHalamanSiswa(1);
      setNamaSiswaBaru("");
      setNisnBaru("");
      setKelasSiswaBaru("");
      alert("Data siswa berhasil disimpan ke database!");
    }
  };


  const handleDownloadTemplate = () => {
    const contoh = [
      {
        NISN: "0089991111",
        "Nama Siswa": "Contoh Nama Siswa",
        Kelas: "XII TKJ 1",
      },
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
          sekolah_id: guruAktif?.sekolah_id || null, // <-- WAJIB DIISI agar tidak terfilter ambilData
        }))
        .filter((s) => s.nisn !== "" && s.nama !== "" && s.kelas !== "");

      if (baru.length === 0) {
        alert("Format kolom Excel tidak sesuai.");
        return;
      }

      // 1. Simpan ke tabel siswa (beserta sekolah_id)
      const { data, error } = await supabase
        .from("siswa")
        .upsert(baru, { onConflict: "nisn" })
        .select();

      if (error) {
        alert("Gagal menyimpan ke tabel siswa: " + error.message);
        e.target.value = "";
        return;
      }

      // 2. Sinkronkan ke master_siswa
      const { error: errMaster } = await supabase.from("master_siswa").upsert(
        baru.map((b) => ({
          nisn: b.nisn,
          nama_siswa: b.nama,
          status: "Aktif",
          sekolah_id: guruAktif?.sekolah_id || null,
        })),
        { onConflict: "nisn" }
      );

      if (errMaster) {
        alert("Gagal menyimpan ke master_siswa: " + errMaster.message);
        e.target.value = "";
        return;
      }

      // 3. Sinkronkan ke rombel_siswa
      if (tpTerpilih) {
        const { error: errRombel } = await supabase.from("rombel_siswa").upsert(
          baru.map((b) => ({
            nisn: b.nisn,
            id_tp: tpTerpilih.id,
            nama_kelas: b.kelas,
          })),
          { onConflict: "nisn,id_tp" }
        );

        if (errRombel) {
          alert("Gagal menyimpan ke rombel_siswa: " + errRombel.message);
          e.target.value = "";
          return;
        }
      }

      // 4. Muat ulang data resmi sesuai sekolah_id & perbarui cache localStorage
      if (data) {
        let queryAll = supabase
          .from("siswa")
          .select("*")
          .order("nama", { ascending: true })
          .range(0, 4999);

        if (guruAktif?.sekolah_id) {
          queryAll = queryAll.eq("sekolah_id", guruAktif.sekolah_id);
        }

        const resAll = await queryAll;
        if (resAll.data) {
          setDaftarSiswa(resAll.data);
          if (guruAktif?.id && typeof window !== "undefined") {
            try {
              const cacheKey = `simonas_cache_data_${guruAktif.id}`;
              const lama = JSON.parse(localStorage.getItem(cacheKey) || "{}");
              localStorage.setItem(
                cacheKey,
                JSON.stringify({ ...lama, daftarSiswa: resAll.data })
              );
            } catch { }
          }
        }
        alert(`Berhasil mengimpor ${data.length} data siswa ke Supabase!`);
      }
      e.target.value = "";
    };
    reader.readAsBinaryString(file);
  };

  // Hapus 1 siswa berdasarkan ID & NISN
  const handleHapusSiswa = async (siswa: Siswa) => {
    if (!confirm(`Yakin ingin menghapus siswa "${siswa.nama}" (${siswa.nisn})?`))
      return;

    const { error } = await supabase.from("siswa").delete().eq("id", siswa.id);
    if (error) {
      alert("Gagal menghapus siswa: " + error.message);
      return;
    }

    // Bersihkan juga dari master_siswa & rombel_siswa
    await supabase.from("rombel_siswa").delete().eq("nisn", siswa.nisn);
    await supabase.from("master_siswa").delete().eq("nisn", siswa.nisn);

    setDaftarSiswa(daftarSiswa.filter((s) => s.id !== siswa.id));
  };

  // Hapus seluruh database siswa (atau sesuai filter kelas yang sedang dipilih)
  const handleHapusSemuaSiswa = async () => {
    const targetKeterangan =
      filterKelasDb === "Semua"
        ? "SELURUH DATA SISWA di semua kelas"
        : `seluruh siswa di kelas "${filterKelasDb}"`;

    const konfirmasi = prompt(
      `PERINGATAN: Anda akan menghapus ${targetKeterangan} secara permanen.\n\nYA untuk melanjutkan:`
    );
    if (konfirmasi !== "YA") return;

    if (filterKelasDb === "Semua") {
      const { error } = await supabase.from("siswa").delete().neq("id", 0);
      if (error) {
        alert("Gagal menghapus semua siswa: " + error.message);
        return;
      }
      await supabase.from("rombel_siswa").delete().neq("nisn", "");
      await supabase.from("master_siswa").delete().neq("nisn", "");
      setDaftarSiswa([]);
    } else {
      const { error } = await supabase
        .from("siswa")
        .delete()
        .eq("kelas", filterKelasDb);
      if (error) {
        alert("Gagal menghapus siswa kelas tersebut: " + error.message);
        return;
      }
      await supabase
        .from("rombel_siswa")
        .delete()
        .eq("nama_kelas", filterKelasDb);
      setDaftarSiswa(daftarSiswa.filter((s) => s.kelas !== filterKelasDb));
    }

    alert("Data siswa berhasil dihapus!");
  };

  const handleTambahTugas = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomorAngka = Number(nomorTugasBaru);
    if (!nomorAngka || nomorAngka < 1 || !materiTugasBaru.trim()) return;

    if (!plottingAktifSaatIni) {
      alert(
        "Pilih Mata Pelajaran dan Kelas spesifik di bagian atas terlebih dahulu sebelum menambah tugas!"
      );
      return;
    }
    if (tugasTerfilterMapel.some((t) => t.nomorTugas === nomorAngka)) {
      alert("Nomor tugas tersebut sudah ada di mapel & kelas ini!");
      return;
    }

    setSedangUploadTugas(true);
    let uploadedFileUrl: string | null = null;
    let namaFileAsli: string | null = null;
    let linkFinal: string | null = null;

    try {
      if (modeLampiranTugas === "file" && fileLampiranTugas) {
        if (fileLampiranTugas.size > 2 * 1024 * 1024) {
          alert("Ukuran file lampiran maksimal 2 MB.");
          setSedangUploadTugas(false);
          return;
        }

        const ekstensi = fileLampiranTugas.name.split(".").pop() || "bin";
        const namaUnik = `soal-guru/plot_${plottingAktifSaatIni.id}_t${nomorAngka}_${Date.now()}.${ekstensi}`;

        const { error: uploadError } = await supabase.storage
          .from("tugas_siswa")
          .upload(namaUnik, fileLampiranTugas, { upsert: true });

        if (uploadError) {
          alert("Gagal mengunggah file lampiran: " + uploadError.message);
          setSedangUploadTugas(false);
          return;
        }

        const { data: urlData } = supabase.storage
          .from("tugas_siswa")
          .getPublicUrl(namaUnik);

        uploadedFileUrl = urlData.publicUrl;
        namaFileAsli = fileLampiranTugas.name;
      } else if (modeLampiranTugas === "link") {
        const linkValid = daftarLinkTugas
          .map((item, idx) => ({
            label: item.label.trim() || `Tautan ${idx + 1}`,
            url: item.url.trim(),
          }))
          .filter((item) => item.url !== "");

        if (linkValid.length > 0) {
          linkFinal = JSON.stringify(linkValid);
        }
      }

      const uraianBersih = uraianTugasBaru.trim() || null;

      const { data, error } = await supabase
        .from("penugasan")
        .insert([
          {
            nomor_tugas: nomorAngka,
            materi: materiTugasBaru.trim(),
            uraian: uraianBersih,
            id_plotting: plottingAktifSaatIni.id,
            file_url: uploadedFileUrl,
            nama_file: namaFileAsli,
            link_url: linkFinal,
          },
        ])
        .select()
        .single();

      if (error) {
        alert("Gagal menyimpan penugasan: " + error.message);
        setSedangUploadTugas(false);
        return;
      }

      setDaftarTugas(
        [
          ...daftarTugas,
          {
            id: data?.id,
            nomorTugas: nomorAngka,
            materi: materiTugasBaru.trim(),
            uraian: uraianBersih || undefined,
            idPlotting: plottingAktifSaatIni.id,
            fileUrl: uploadedFileUrl || undefined,
            namaFile: namaFileAsli || undefined,
            linkUrl: linkFinal || undefined,
          },
        ].sort((a, b) => a.nomorTugas - b.nomorTugas)
      );
      setNomorTugasBaru("");
      setMateriTugasBaru("");
      setUraianTugasBaru("");
      setModeLampiranTugas("none");
      setFileLampiranTugas(null);
      setDaftarLinkTugas([{ label: "", url: "" }]);
      alert(
        `Penugasan untuk ${plottingAktifSaatIni.nama_mapel} (${plottingAktifSaatIni.nama_kelas}) berhasil disimpan!`
      );
    } finally {
      setSedangUploadTugas(false);
    }
  };

  const handleSimpanEditTugas = async (tugasTarget: Penugasan) => {
    if (!editMateriTugas.trim()) return;

    const query = supabase
      .from("penugasan")
      .update({ materi: editMateriTugas.trim() });

    const { error } = tugasTarget.id
      ? await query.eq("id", tugasTarget.id)
      : await query
        .eq("nomor_tugas", tugasTarget.nomorTugas)
        .eq("id_plotting", tugasTarget.idPlotting || "");

    if (error) {
      alert("Gagal mengubah penugasan: " + error.message);
      return;
    }

    setDaftarTugas(
      daftarTugas.map((t) =>
        (tugasTarget.id ? t.id === tugasTarget.id : t.nomorTugas === tugasTarget.nomorTugas && t.idPlotting === tugasTarget.idPlotting)
          ? { ...t, materi: editMateriTugas.trim() }
          : t
      )
    );
    setEditNomorTugas(null);
    setEditMateriTugas("");
  };

  const handleHapusTugas = async (tugasTarget: Penugasan) => {
    if (!confirm(`Yakin ingin menghapus Tugas ${tugasTarget.nomorTugas} (${tugasTarget.materi})?`))
      return;

    const query = supabase.from("penugasan").delete();

    const { error } = tugasTarget.id
      ? await query.eq("id", tugasTarget.id)
      : await query
        .eq("nomor_tugas", tugasTarget.nomorTugas)
        .eq("id_plotting", tugasTarget.idPlotting || "");

    if (error) {
      alert("Gagal menghapus penugasan: " + error.message);
      return;
    }

    setDaftarTugas(
      daftarTugas.filter((t) =>
        tugasTarget.id
          ? t.id !== tugasTarget.id
          : !(t.nomorTugas === tugasTarget.nomorTugas && t.idPlotting === tugasTarget.idPlotting)
      )
    );
  };

  const [intervalHeader, setIntervalHeader] = useState({
    A: { min: 90, max: 100 },
    B: { min: 80, max: 89 },
    C: { min: 70, max: 79 },
    D: { min: 0, max: 69 },
  });
  const [predikatDipilih, setPredikatDipilih] = useState<"A" | "B" | "C">("A");
  const [simpanIntervalLoading, setSimpanIntervalLoading] = useState(false);

  useEffect(() => {
    const dataInterval = (tpTerpilih as any)?.interval_predikat;
    if (dataInterval) {
      setIntervalHeader(dataInterval);
    }
  }, [tpTerpilih]);

  const handleSimpanIntervalHeader = async () => {
    if (!tpTerpilih?.id) {
      alert("Pilih Tahun Pelajaran terlebih dahulu.");
      return;
    }

    // Validasi hanya untuk A, B, dan C yang diinput user
    for (const h of ["A", "B", "C"] as const) {
      if (intervalHeader[h].min > intervalHeader[h].max) {
        alert(`Nilai Minimal predikat ${h} tidak boleh lebih besar dari Maksimal.`);
        return;
      }
    }

    // Otomatis sesuaikan batas maksimal D agar tepat di bawah minimal C
    const intervalFinal = {
      ...intervalHeader,
      D: {
        min: 0,
        max: Math.max(0, intervalHeader.C.min - 1),
      },
    };
    setIntervalHeader(intervalFinal);

    // Perbarui state lokal seketika agar langsung berefek di tabel nilai
    setTpTerpilih((prev: any) =>
      prev ? { ...prev, interval_predikat: intervalFinal } : prev
    );

    if (!navigator.onLine) {
      tambahAntreanOffline({
        tabel: "tahun_pelajaran",
        aksi: "update",
        payload: { interval_predikat: intervalFinal },
        kondisi: { id: tpTerpilih.id },
      });
      alert(
        "Mode Offline: Perubahan Interval Predikat disimpan sementara di laptop dan akan terkirim otomatis saat online!"
      );
      return;
    }

    setSimpanIntervalLoading(true);
    const { error } = await supabase
      .from("tahun_pelajaran")
      .update({ interval_predikat: intervalFinal })
      .eq("id", tpTerpilih.id);

    if (error) {
      tambahAntreanOffline({
        tabel: "tahun_pelajaran",
        aksi: "update",
        payload: { interval_predikat: intervalFinal },
        kondisi: { id: tpTerpilih.id },
      });
      alert(
        "Koneksi terganggu: Perubahan Interval Predikat disimpan di antrean laptop dan akan terkirim otomatis saat sinyal pulih."
      );
    } else {
      await loadDataAkademik(tpTerpilih.id);
      alert("Interval Predikat Nilai berhasil disimpan!");
    }
    setSimpanIntervalLoading(false);
  };

  const [isOnline, setIsOnline] = useState(true);
  const [jumlahAntrean, setJumlahAntrean] = useState(0);
  const [sedangSinkron, setSedangSinkron] = useState(false);

  const jalankanSinkronisasiOffline = async () => {
    if (!navigator.onLine) return;
    const sisaAwal = ambilAntreanOffline().length;
    if (sisaAwal === 0) return;

    setSedangSinkron(true);
    const hasil = await prosesAntreanOffline();
    setJumlahAntrean(hasil.sisa);
    setSedangSinkron(false);

    if (hasil.berhasil > 0) {
      await loadDataAkademik(tpTerpilih?.id, guruDipantauId);
    }
  };

  useEffect(() => {
    setIsOnline(navigator.onLine);
    setJumlahAntrean(ambilAntreanOffline().length);

    jalankanSinkronisasiOffline();

    const handleOnline = () => {
      setIsOnline(true);
      jalankanSinkronisasiOffline();
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueueUpdate = () =>
      setJumlahAntrean(ambilAntreanOffline().length);

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (ambilAntreanOffline().length > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("simonas-queue-updated", handleQueueUpdate);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("simonas-queue-updated", handleQueueUpdate);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* HEADER APLIKASI */}
      <header className="bg-white p-4 sm:px-6 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <img
            src="/simonas-logo-192.png"
            alt="Logo SiMonAS"
            className="w-10 h-10 rounded-xl object-contain shrink-0"
          />
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight leading-tight">
              SiMonAS{" "}
              <span className="font-normal text-slate-400 mx-1">-</span>{" "}
              <span className="font-medium text-slate-600 text-base sm:text-lg">
                Sistem Monitoring dan Asesmen Siswa
              </span>
            </h1>
          </div>
        </div>

        <div className="text-xs font-semibold text-slate-600 px-1 py-1 w-fit">
          {guruAktif.is_admin ? "Panel Admin & Guru" : "Created by: Albitya Technology"}
        </div>

      </header>

      {(!isOnline || jumlahAntrean > 0 || sedangSinkron) && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${!isOnline
            ? "bg-amber-50 border-amber-300 text-amber-900"
            : "bg-blue-50 border-blue-300 text-blue-900"
            }`}
        >
          <div>
            {!isOnline ? (
              <span>
                ⚠️ <strong>Mode Offline:</strong> Koneksi internet terputus. Perubahan data disimpan sementara di laptop ({jumlahAntrean} antrean).
              </span>
            ) : sedangSinkron ? (
              <span>
                🔄 <strong>Menyinkronkan {jumlahAntrean} data tertunda</strong> ke server Supabase...
              </span>
            ) : (
              <span>
                ⏳ Terdapat <strong>{jumlahAntrean} data</strong> belum terkirim ke server.
              </span>
            )}
          </div>

          {isOnline && jumlahAntrean > 0 && !sedangSinkron && (
            <button
              type="button"
              onClick={jalankanSinkronisasiOffline}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg font-semibold"
            >
              Kirim Sekarang
            </button>
          )}
        </div>
      )}

      {/* BAR FILTER AKADEMIK (TAHUN PELAJARAN, MAPEL, KELAS) */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {((guruAktif as any).is_super_admin || (guruAktif as any).role === "super_admin") && (
            <div>
              <label className="block text-[11px] font-bold text-indigo-700 uppercase">
                Mode Pantau Super Admin
              </label>
              <select
                value={guruDipantauId}
                onChange={(e) => {
                  const idBaru = e.target.value;
                  setGuruDipantauId(idBaru);
                  setMapelTerpilih("Semua");
                  setKelasPlottingTerpilih("Semua");
                  loadDataAkademik(tpTerpilih?.id, idBaru);
                }}
                className="border-2 border-indigo-300 rounded-lg px-3 py-1.5 text-sm font-semibold bg-indigo-50 text-indigo-900"
              >
                <option value={guruAktif.id}>
                  Data Saya (Pribadi)
                </option>
                <option value="SEMUA">-- Pantau Semua Guru --</option>
                {daftarSemuaGuru
                  .filter((g) => g.id !== guruAktif.id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      Guru: {g.nama_guru}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase">
              Tahun Pelajaran
            </label>
            <select
              value={tpTerpilih?.id || ""}
              onChange={(e) => {
                const tpBaru = listTp.find((t) => t.id === e.target.value);
                if (tpBaru) {
                  setTpTerpilih(tpBaru);
                  setMapelTerpilih("Semua");
                  setKelasPlottingTerpilih("Semua");
                  loadDataAkademik(tpBaru.id, guruDipantauId);
                }
              }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium bg-white text-slate-800"
            >
              {listTp.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.nama_tp} {tp.is_active ? "(Aktif)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase">
              Mata Pelajaran
            </label>
            <select
              value={mapelTerpilih}
              onChange={(e) => {
                setMapelTerpilih(e.target.value);
                setKelasPlottingTerpilih("Semua");
              }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium bg-white text-slate-800"
            >
              <option value="Semua">-- Semua Mapel --</option>
              {daftarMapelUnik.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase">
              Kelas (Sesuai Mapel)
            </label>
            <select
              value={kelasPlottingTerpilih}
              onChange={(e) => {
                const val = e.target.value;
                setKelasPlottingTerpilih(val);
                setFilterKelasDb(val);
                setFilterKelasTuntas(val);
              }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium bg-white text-blue-700"
            >
              <option value="Semua">-- Semua Kelas --</option>
              {daftarKelasByMapel.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full lg:w-auto border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-4">
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
              Interval Predikat Nilai (Min – Max)
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
              {/* Grid 3 Kolom: Dropdown Predikat, Nilai Min, Nilai Max */}
              <div className="grid grid-cols-3 gap-2">
                {/* Kolom 1: Dropdown Predikat A, B, C */}
                {/* Kolom 1: Dropdown Predikat A, B, C */}
                <select
                  value={predikatDipilih}
                  onChange={(e) =>
                    setPredikatDipilih(e.target.value as "A" | "B" | "C")
                  }
                  title="Pilih Predikat"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-xs font-bold text-center text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                </select>

                {/* Kolom 2: Nilai Minimal */}
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Min"
                  title={`Minimal ${predikatDipilih}`}
                  value={intervalHeader[predikatDipilih]?.min ?? 0}
                  onChange={(e) =>
                    setIntervalHeader((prev) => ({
                      ...prev,
                      [predikatDipilih]: {
                        ...prev[predikatDipilih],
                        min: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full sm:w-20 text-center border border-slate-300 rounded-lg px-2 py-2 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />

                {/* Kolom 3: Nilai Maksimal */}
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Max"
                  title={`Maksimal ${predikatDipilih}`}
                  value={intervalHeader[predikatDipilih]?.max ?? 0}
                  onChange={(e) =>
                    setIntervalHeader((prev) => ({
                      ...prev,
                      [predikatDipilih]: {
                        ...prev[predikatDipilih],
                        max: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full sm:w-20 text-center border border-slate-300 rounded-lg px-2 py-2 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <button
                type="button"
                disabled={simpanIntervalLoading}
                onClick={handleSimpanIntervalHeader}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 sm:py-2 rounded-lg transition disabled:opacity-50 w-full sm:w-auto sm:self-stretch flex items-center justify-center cursor-pointer"
              >
                {simpanIntervalLoading ? "..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>

        {/* TOMBOL KONTROL SESI LIVE HP SISWA */}
        {plottingAktifSaatIni && (
          <div className="flex items-center gap-2">
            {plottingAktifSaatIni.is_sesi_aktif ? (
              <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-3 py-1.5 rounded-lg text-xs font-bold">
                ● Sesi HP Siswa Aktif ({plottingAktifSaatIni.nama_kelas})
              </span>
            ) : (
              <button
                onClick={handleAktifkanSesiHeader}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm"
              >
                Aktifkan Sesi HP ({plottingAktifSaatIni.nama_kelas})
              </button>
            )}
          </div>
        )}
      </div>

      {/* PENANDA TAB AKTIF */}
      <div className="flex justify-end">
        <div className="text-xs text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm">
          Tab Aktif:{" "}
          <strong className="text-emerald-700 capitalize">
            {tabGuru.replace("_", " ")}
          </strong>
        </div>
      </div>

      {/* NAVIGASI TAB UTAMA */}
      <div className="flex flex-wrap gap-2">
        {/* 1. Pengaturan Akademik (Harus di luar & di atas tombol Database Siswa) */}
        <button
          onClick={() => setTabGuru("akademik")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "akademik"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border border-slate-300"
            }`}
        >
          ⚙ Pengaturan Akademik
        </button>

        {/* 2. Database Siswa */}
        <button
          onClick={() => setTabGuru("siswa")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "siswa"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border border-slate-300"
            }`}
        >
          Database Siswa
        </button>

        <button
          onClick={() => setTabGuru("kehadiran")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "kehadiran"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          Daftar Hadir
        </button>
        <button
          onClick={() => setTabGuru("penugasan")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "penugasan"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          Daftar Penugasan
        </button>
        <button
          onClick={() => setTabGuru("pengajuan")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "pengajuan"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          Daftar Responsi (
          {asistensiTerfilterMapel.filter((d) => d.responGuru === "Menunggu Respon").length})
        </button>
        <button
          onClick={() => setTabGuru("tuntas")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "tuntas"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          Daftar Ketuntasan
        </button>
        <button
          onClick={() => setTabGuru("histori_responsi")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "histori_responsi"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          📜 Histori Responsi
        </button>
        <button
          onClick={() => setTabGuru("nilai_akhir")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tabGuru === "nilai_akhir"
            ? "bg-emerald-600 text-white"
            : "bg-white text-slate-700 border"
            }`}
        >
          Nilai Akhir
        </button>

      </div>

      {tabGuru === "akademik" && (
        <TabPengaturanAkademik
          guruAktif={guruAktif}
          tpAktif={tpTerpilih}
          onUpdateAkademik={() => loadDataAkademik(tpTerpilih?.id)}
        />
      )}


      {(tabGuru === "kehadiran" || tabGuru === "nilai_akhir") && (
        <TabKehadiranNilai
          mode={tabGuru}
          daftarSiswa={
            kelasPlottingTerpilih === "Semua"
              ? daftarSiswa.filter((s) =>
                listPlotting.some((p) => p.nama_kelas === s.kelas)
              )
              : daftarSiswa.filter((s) => s.kelas === kelasPlottingTerpilih)
          }
          daftarTugas={tugasTerfilterMapel}
          dataAsistensi={asistensiTerfilterMapel}
          dataKehadiran={dataKehadiran}
          setDataKehadiran={setDataKehadiran}
          idPlottingAktif={plottingAktifSaatIni?.id || null}
          kelasHeader={kelasPlottingTerpilih}
          namaMapelHeader={mapelTerpilih}
          intervalPredikat={intervalHeader}
        />
      )}


      {tabGuru === "pengajuan" && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b bg-emerald-50">
            <h2 className="font-semibold text-emerald-900">
              Daftar Pengajuan Menunggu Respon
            </h2>
          </div>
          <div className="divide-y">
            {asistensiTerfilterMapel.filter((d) => d.responGuru === "Menunggu Respon")
              .length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Tidak ada pengajuan baru yang menunggu respon.
              </p>
            ) : (
              asistensiTerfilterMapel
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

                      {/* TOMBOL LIHAT FILE / LINK TUGAS SISWA */}
                      {(item.fileTugasUrl || item.linkTugasEksternal) && (
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {item.fileTugasUrl && (
                            <a
                              href={item.fileTugasUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
                            >
                              <span>📄 Lihat / Unduh File</span>
                              {item.namaFileAsli && (
                                <span className="max-w-[140px] truncate text-[11px] font-normal text-indigo-600">
                                  ({item.namaFileAsli})
                                </span>
                              )}
                            </a>
                          )}
                          {item.linkTugasEksternal && (
                            <a
                              href={item.linkTugasEksternal}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition"
                            >
                              <span>🔗 Buka Link Tugas</span>
                            </a>
                          )}
                        </div>
                      )}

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
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Nilai Angka (0–100)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={
                                statusGuru === "Tuntas" ? nilaiAngkaInput : ""
                              }
                              onChange={(e) =>
                                setNilaiAngkaInput(
                                  Math.max(
                                    0,
                                    Math.min(100, Number(e.target.value) || 0)
                                  )
                                )
                              }
                              disabled={statusGuru !== "Tuntas"}
                              placeholder="0–100"
                              className="w-full border rounded p-2 text-sm bg-white disabled:bg-slate-200 text-slate-800 font-bold"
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
                                "-",
                                statusGuru === "Tuntas" ? nilaiAngkaInput : 0,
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
            <span className="font-semibold">
              Daftar Nilai Tuntas{" "}
              {kelasPlottingTerpilih !== "Semua" && (
                <span className="text-slate-500 font-normal">
                  ({kelasPlottingTerpilih})
                </span>
              )}
            </span>
            <div className="flex flex-wrap gap-2 text-xs">

              <div className="relative w-full sm:w-60">
                <input
                  type="text"
                  value={cariSiswaTuntas}
                  onChange={(e) => setCariSiswaTuntas(e.target.value)}
                  placeholder="Cari nama siswa..."
                  className="w-full pl-3 pr-7 py-1.5 bg-white border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {cariSiswaTuntas && (
                  <button
                    type="button"
                    onClick={() => setCariSiswaTuntas("")}
                    title="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={filterSiswaTuntas}
                onChange={(e) => setFilterSiswaTuntas(e.target.value)}
                className="border rounded px-2.5 py-1.5 bg-white"
              >
                <option value="Semua">Semua Siswa</option>
                {daftarSiswa
                  .filter((s) => {
                    const kelasDiampu = listPlotting.map((p) => p.nama_kelas);
                    const cocokDiampu =
                      guruAktif.is_admin || guruAktif.is_super_admin
                        ? true
                        : kelasDiampu.includes(s.kelas);
                    const cocokHeader =
                      kelasPlottingTerpilih === "Semua" ||
                      s.kelas === kelasPlottingTerpilih;
                    return cocokDiampu && cocokHeader;
                  })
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
                {asistensiTerfilterMapel
                  .filter((d) => d.status === "Tuntas")
                  .filter(
                    (d) =>
                      filterSiswaTuntas === "Semua" ||
                      d.namaSiswa === filterSiswaTuntas
                  )
                  .filter((d) => {
                    const kataKunci = cariSiswaTuntas.trim().toLowerCase();
                    return (
                      !kataKunci ||
                      d.namaSiswa.toLowerCase().includes(kataKunci)
                    );
                  })
                  .map((item) => (
                    <tr key={item.id}>
                      <td className="p-3 font-medium">{item.namaSiswa}</td>
                      <td className="p-3">{item.kelas}</td>
                      <td className="p-3">Tugas {item.tugasKe}</td>
                      <td className="p-3">{item.materi}</td>
                      <td className="p-3 text-slate-500">{item.tglPeriksa}</td>
                      <td className="p-3 font-bold text-emerald-700">
                        {hitungPredikatDariInterval(item.nilaiAngka, intervalHeader)} ({item.nilaiAngka})
                      </td>

                      <td className="p-3 text-slate-600">{item.catatanGuru}</td>
                    </tr>
                  ))}
              </tbody>

            </table>
          </div>
        </div>
      )}


      {tabGuru === "histori_responsi" && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b bg-slate-50 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">
                Log Histori Responsi & Pemeriksaan Guru
              </h2>
              <p className="text-xs text-slate-500">
                Rekam jejak seluruh pemeriksaan tugas (Tuntas maupun Belum Tuntas) sebagai bukti pertanggungjawaban akademik.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const riwayatSelesai = asistensiTerfilterMapel.filter(
                  (d) => d.responGuru === "Sudah Direspon"
                );
                const rows = riwayatSelesai.map((item, i) => ({
                  No: i + 1,
                  "Waktu Pemeriksaan":
                    item.waktuRespon && item.waktuRespon !== "-"
                      ? new Date(item.waktuRespon).toLocaleString("id-ID")
                      : item.tglPeriksa,
                  "Guru Pemeriksa": item.pemeriksaNama || "-",
                  "Nama Siswa": item.namaSiswa,
                  Kelas: item.kelas,
                  "Tugas Ke": item.tugasKe,
                  Materi: item.materi,
                  "Hasil Status": item.status,
                  Nilai:
                    item.nilaiAngka !== "-"
                      ? `${item.nilaiAngka} (${item.nilaiHuruf})`
                      : "-",
                  "Catatan / Alasan Guru": item.catatanGuru,
                }));
                const ws = XLSX.utils.json_to_sheet(rows);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Histori_Responsi");
                XLSX.writeFile(wb, "Laporan_Histori_Responsi_Guru.xlsx");
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              Download Laporan Excel
            </button>
          </div>

          {/* TOOLBAR AKSI & FILTER HISTORI RESPONSI */}
          <div className="p-4 border-b bg-white space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {selectedLogIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleHapusLogTerpilih}
                  disabled={isDeletingLog}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition flex items-center gap-1.5 shadow-sm"
                >
                  <span>🗑️ Hapus Terpilih ({selectedLogIds.length})</span>
                </button>
              )}
              {semuaLogHistori.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetSemuaLog}
                  disabled={isDeletingLog}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition"
                >
                  ⚠️ Reset Semua Log ({semuaLogHistori.length})
                </button>
              )}
            </div>

            {/* BAR PENCARIAN & FILTER */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="🔍 Cari nama siswa atau catatan..."
                value={filterLogSearch}
                onChange={(e) => {
                  setFilterLogSearch(e.target.value);
                  setPageLogHistori(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <select
                value={filterLogTugas}
                onChange={(e) => {
                  setFilterLogTugas(e.target.value);
                  setPageLogHistori(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="SEMUA">Semua Tugas & Materi</option>
                {opsiFilterTugasLog.map((t, idx) => (
                  <option key={idx} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={filterLogStatus}
                onChange={(e) => {
                  setFilterLogStatus(e.target.value);
                  setPageLogHistori(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="SEMUA">Semua Keputusan</option>
                <option value="Tuntas">Tuntas</option>
                <option value="Belum Tuntas">Belum Tuntas</option>
              </select>
            </div>
          </div>

          {/* TABEL HISTORI RESPONSI */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <button
                      type="button"
                      onClick={togglePilihSemuaHalaman}
                      title="Pilih semua di halaman ini"
                      className={`w-5 h-5 rounded border flex items-center justify-center mx-auto transition ${semuaDiHalamanTercentang
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-white border-slate-300 hover:border-emerald-500"
                        }`}
                    >
                      {semuaDiHalamanTercentang && (
                        <span className="text-xs font-bold leading-none">✓</span>
                      )}
                    </button>
                  </th>
                  <th className="p-3">Waktu Respon</th>
                  <th className="p-3">Guru Pemeriksa</th>
                  <th className="p-3">Siswa & Kelas</th>
                  <th className="p-3">Tugas & Materi</th>
                  <th className="p-3">Keputusan</th>
                  <th className="p-3">Nilai</th>
                  <th className="p-3">Catatan Pertanggungjawaban</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logHistoriTampil.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-400">
                      {semuaLogHistori.length === 0
                        ? "Belum ada histori responsi yang tercatat."
                        : "Tidak ada log yang cocok dengan filter pencarian."}
                    </td>
                  </tr>
                ) : (
                  logHistoriTampil.map((item) => {
                    const infoPlot = listPlotting.find(
                      (p) => p.id === item.idPlotting
                    );
                    const namaGuruTampil =
                      item.pemeriksaNama && item.pemeriksaNama !== "-"
                        ? item.pemeriksaNama
                        : infoPlot?.data_guru?.nama_guru || "-";
                    const isChecked = selectedLogIds.includes(item.id);

                    return (
                      <tr
                        key={item.id}
                        onClick={() => togglePilihSatuLog(item.id)}
                        className={`cursor-pointer transition ${isChecked ? "bg-emerald-50/70" : "hover:bg-slate-50"
                          }`}
                      >
                        <td
                          className="p-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => togglePilihSatuLog(item.id)}
                            className={`w-5 h-5 rounded border flex items-center justify-center mx-auto transition ${isChecked
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "bg-white border-slate-300 hover:border-emerald-500"
                              }`}
                          >
                            {isChecked && (
                              <span className="text-xs font-bold leading-none">
                                ✓
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="p-3 text-xs text-slate-500 whitespace-nowrap">
                          {item.waktuRespon && item.waktuRespon !== "-"
                            ? new Date(item.waktuRespon).toLocaleString("id-ID", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                            : item.tglPeriksa}
                        </td>
                        <td className="p-3 font-semibold text-indigo-700">
                          <div>{namaGuruTampil}</div>
                          {infoPlot && (
                            <div className="text-[11px] font-normal text-slate-500">
                              {infoPlot.nama_mapel}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-900">
                            {item.namaSiswa}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.kelas}
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="font-semibold">
                            Tugas {item.tugasKe}:
                          </span>{" "}
                          {item.materi}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-bold ${item.status === "Tuntas"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                              }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="p-3 font-bold">
                          {item.nilaiAngka !== "-"
                            ? `${item.nilaiAngka} (${hitungPredikatDariInterval(
                              item.nilaiAngka,
                              intervalHeader
                            )})`
                            : "-"}
                        </td>

                        <td className="p-3 text-slate-600">
                          {item.catatanGuru}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* NAVIGASI PAGINASI (10 LOG PER HALAMAN) */}
          {logHistoriTerfilter.length > 0 && (
            <div className="p-4 border-t bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div>
                Menampilkan{" "}
                <span className="font-semibold text-slate-800">
                  {indexAwalLog + 1}–
                  {Math.min(indexAwalLog + LOG_PER_PAGE, logHistoriTerfilter.length)}
                </span>{" "}
                dari{" "}
                <span className="font-semibold text-slate-800">
                  {logHistoriTerfilter.length}
                </span>{" "}
                log responsi
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={halamanLogAktif === totalHalamanLog}
                  onClick={() =>
                    setPageLogHistori((p) => Math.min(totalHalamanLog, p + 1))
                  }
                  className="px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Berikutnya &rarr;
                </button>
              </div>
            </div>
          )}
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
                onChange={(e) => setNamaSiswaBaru(e.target.value.toUpperCase())}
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
              {guruAktif.is_admin || guruAktif.is_super_admin ? (
                <>
                  <input
                    type="text"
                    list="daftar-kelas-plotting"
                    placeholder="Kelas (Contoh: XII TKJ 1)"
                    value={kelasSiswaBaru}
                    onChange={(e) => setKelasSiswaBaru(e.target.value)}
                    className="w-full border rounded-lg p-2 text-sm"
                    required
                  />
                  <datalist id="daftar-kelas-plotting">
                    {Array.from(
                      new Set([
                        ...listPlotting.map((p) => p.nama_kelas),
                        ...daftarSiswa.map((s) => s.kelas),
                      ])
                    )
                      .filter(Boolean)
                      .map((kls) => (
                        <option key={kls} value={kls} />
                      ))}
                  </datalist>
                </>
              ) : (
                <select
                  value={kelasSiswaBaru}
                  onChange={(e) => setKelasSiswaBaru(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm bg-white"
                  required
                >
                  <option value="">-- Pilih Kelas yang Diampu --</option>
                  {Array.from(
                    new Set(listPlotting.map((p) => p.nama_kelas).filter(Boolean))
                  )
                    .sort()
                    .map((kls) => (
                      <option key={kls} value={kls}>
                        {kls}
                      </option>
                    ))}
                </select>
              )}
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

          {(() => {
            const isAdminSekolah = Boolean(
              guruAktif.is_admin || guruAktif.is_super_admin
            );

            // Daftar kelas yang diampu guru ini dari plotting_mengajar
            const normKelas = (k?: string) => (k || "").trim().toLowerCase();

            // Daftar kelas yang diampu guru ini dari plotting_mengajar
            const kelasDiampuGuru = Array.from(
              new Set(listPlotting.map((p) => (p.nama_kelas || "").trim()).filter(Boolean))
            ).sort();

            const setKelasDiampuNorm = new Set(kelasDiampuGuru.map(normKelas));

            // Admin melihat semua kelas di sekolah; guru biasa hanya melihat kelas yang diampunya
            const daftarKelasUntukFilter = isAdminSekolah
              ? daftarKelasUnik
              : kelasDiampuGuru;

            // Saring daftar siswa dasar sesuai hak akses (kebal beda huruf besar/kecil & spasi)
            const siswaSesuaiHakAkses = isAdminSekolah
              ? daftarSiswa
              : daftarSiswa.filter((s) => setKelasDiampuNorm.has(normKelas(s.kelas)));


            // Jika filterKelasDb sebelumnya terpilih kelas yang tidak ada di daftar, fallback ke "Semua"
            // Jika filterKelasDb sebelumnya terpilih kelas yang tidak ada di daftar, fallback ke "Semua"
            // Biarkan kosong jika belum dipilih; jika sudah dipilih tapi tidak ada di daftar, reset ke ""
            const filterKelasAktif =
              filterKelasDb === "Semua" ||
                daftarKelasUntukFilter.some((k) => normKelas(k) === normKelas(filterKelasDb))
                ? filterKelasDb
                : "";

            // Jika belum memilih kelas (""), tampilkan array kosong []
            const siswaDbTerfilter =
              filterKelasAktif === ""
                ? []
                : siswaSesuaiHakAkses.filter(
                  (s) =>
                    filterKelasAktif === "Semua" ||
                    normKelas(s.kelas) === normKelas(filterKelasAktif)
                );

            const totalHalaman = Math.max(
              1,
              Math.ceil(siswaDbTerfilter.length / JUMLAH_PER_HALAMAN)
            );
            const halamanAktif = Math.min(halamanSiswa, totalHalaman);
            const indeksAwal = (halamanAktif - 1) * JUMLAH_PER_HALAMAN;
            const siswaTampil = siswaDbTerfilter.slice(
              indeksAwal,
              indeksAwal + JUMLAH_PER_HALAMAN
            );

            return (
              <div className="lg:col-span-2 bg-white rounded-xl shadow-sm overflow-hidden">
                <div className="p-4 border-b bg-slate-50 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="font-semibold text-sm block">
                      Daftar Nama Siswa ({siswaDbTerfilter.length} siswa)
                    </span>
                    {siswaDbTerfilter.length > 0 && (
                      <span className="text-[11px] text-slate-500">
                        Menampilkan no. {indeksAwal + 1} –{" "}
                        {Math.min(
                          indeksAwal + JUMLAH_PER_HALAMAN,
                          siswaDbTerfilter.length
                        )}{" "}
                        dari {siswaDbTerfilter.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={filterKelasAktif}
                      onChange={(e) => {
                        setFilterKelasDb(e.target.value);
                        setHalamanSiswa(1);
                      }}
                      className="border rounded px-2.5 py-1 text-xs bg-white font-medium text-slate-700"
                    >
                      <option value="">-- Pilih Kelas untuk Menampilkan Siswa --</option>
                      <option value="Semua">
                        {isAdminSekolah ? "Tampilkan Semua Kelas" : "Tampilkan Semua Kelas Diampu"}
                      </option>
                      {daftarKelasUntukFilter.map((kls) => (
                        <option key={kls} value={kls}>
                          {kls}
                        </option>
                      ))}
                    </select>
                    {isAdminSekolah && siswaSesuaiHakAkses.length > 0 && (
                      <button
                        type="button"
                        onClick={handleHapusSemuaSiswa}
                        className="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1 rounded text-xs font-semibold transition"
                      >
                        {filterKelasAktif === ""
                          ? "Silakan pilih kelas pada dropdown di pojok kanan atas untuk menampilkan daftar siswa."
                          : !isAdminSekolah && kelasDiampuGuru.length === 0
                            ? "Anda belum mem-plotting kelas di tab Pengaturan Akademik."
                            : "Belum ada data siswa pada kelas yang dipilih."}

                      </button>
                    )}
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
                        {isAdminSekolah && (
                          <th className="p-3 text-right">Aksi</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {siswaTampil.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isAdminSekolah ? 5 : 4}
                            className="p-6 text-center text-slate-400"
                          >
                            {!isAdminSekolah && kelasDiampuGuru.length === 0
                              ? "Anda belum mem-plotting kelas di tab Pengaturan Akademik."
                              : "Belum ada data siswa pada kelas yang Anda ampu."}
                          </td>
                        </tr>
                      ) : (
                        siswaTampil.map((s, idx) => (
                          <tr key={s.id}>
                            <td className="p-3">{indeksAwal + idx + 1}</td>
                            <td className="p-3 text-slate-500">{s.nisn}</td>
                            <td className="p-3 font-medium">{s.nama}</td>
                            <td className="p-3">{s.kelas}</td>
                            {isAdminSekolah && (
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleHapusSiswa(s)}
                                  className="text-xs text-rose-600 hover:underline font-medium"
                                >
                                  Hapus
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {totalHalaman > 1 && (
                  <div className="p-3 border-t bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      Halaman <strong>{halamanAktif}</strong> dari{" "}
                      <strong>{totalHalaman}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={halamanAktif <= 1}
                        onClick={() => setHalamanSiswa(halamanAktif - 1)}
                        className="px-3 py-1 rounded border bg-white hover:bg-slate-100 disabled:opacity-40 font-medium"
                      >
                        ← Sebelumnya
                      </button>
                      <button
                        type="button"
                        disabled={halamanAktif >= totalHalaman}
                        onClick={() => setHalamanSiswa(halamanAktif + 1)}
                        className="px-3 py-1 rounded border bg-white hover:bg-slate-100 disabled:opacity-40 font-medium"
                      >
                        Berikutnya →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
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
                  placeholder="Contoh: 1"
                  value={nomorTugasBaru}
                  onChange={(e) => setNomorTugasBaru(e.target.value)}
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
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Uraian Materi Penugasan
                </label>
                <textarea
                  rows={3}
                  placeholder="Bila ada..."
                  value={uraianTugasBaru}
                  onChange={(e) => setUraianTugasBaru(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Lampiran Soal / Materi (Opsional)
                </label>
                <div className="flex gap-1.5 mb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModeLampiranTugas("none");
                      setFileLampiranTugas(null);
                      setDaftarLinkTugas([{ label: "", url: "" }]);
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-medium border ${modeLampiranTugas === "none"
                        ? "bg-slate-700 text-white border-slate-700"
                        : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                  >
                    Tanpa Lampiran
                  </button>
                  <button
                    type="button"
                    onClick={() => setModeLampiranTugas("file")}
                    className={`px-2.5 py-1 rounded text-xs font-medium border ${modeLampiranTugas === "file"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                  >
                    📎 Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => setModeLampiranTugas("link")}
                    className={`px-2.5 py-1 rounded text-xs font-medium border ${modeLampiranTugas === "link"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                  >
                    🔗 Link
                  </button>
                </div>

                {modeLampiranTugas === "file" && (
                  <div className="p-2.5 bg-slate-50 border rounded-lg space-y-1">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.zip"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (file && file.size > 2 * 1024 * 1024) {
                          alert("Ukuran file maksimal 2 MB!");
                          e.target.value = "";
                          setFileLampiranTugas(null);
                          return;
                        }
                        setFileLampiranTugas(file);
                      }}
                      className="w-full text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <p className="text-[11px] text-slate-400">
                      PDF, Word, Excel, PPT, Foto, ZIP (Maks. 2 MB)
                    </p>
                  </div>
                )}

                {modeLampiranTugas === "link" && (
                  <div className="space-y-2 p-2.5 bg-slate-50 border rounded-lg">
                    {daftarLinkTugas.map((item, idx) => (
                      <div key={idx} className="space-y-1 border-b pb-2 last:border-b-0 last:pb-0">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder={`Judul link ${idx + 1} (opsional)`}
                            value={item.label}
                            onChange={(e) => {
                              const salinan = [...daftarLinkTugas];
                              salinan[idx].label = e.target.value;
                              setDaftarLinkTugas(salinan);
                            }}
                            className="w-full border rounded p-1.5 text-xs bg-white"
                          />
                          {daftarLinkTugas.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDaftarLinkTugas(
                                  daftarLinkTugas.filter((_, i) => i !== idx)
                                )
                              }
                              className="px-2 text-xs text-red-600 hover:bg-red-50 rounded border border-red-200 bg-white"
                              title="Hapus link"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        <input
                          type="url"
                          placeholder="https://..."
                          value={item.url}
                          onChange={(e) => {
                            const salinan = [...daftarLinkTugas];
                            salinan[idx].url = e.target.value;
                            setDaftarLinkTugas(salinan);
                          }}
                          className="w-full border rounded p-1.5 text-xs bg-white"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setDaftarLinkTugas([...daftarLinkTugas, { label: "", url: "" }])
                      }
                      className="text-xs text-blue-600 font-medium hover:underline"
                    >
                      + Tambah Link Lainnya
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={sedangUploadTugas}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white px-4 py-2 rounded-lg text-sm font-medium w-full"
              >
                {sedangUploadTugas ? "Mengunggah & Menyimpan..." : "Simpan Penugasan"}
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
                  {tugasTerfilterMapel.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-6 text-center text-slate-400">
                        Belum ada penugasan untuk mata pelajaran & kelas Anda.
                      </td>
                    </tr>
                  ) : (
                    [...tugasTerfilterMapel]
                      .sort((a, b) => {
                        const plotA = listPlotting.find((p) => p.id === a.idPlotting);
                        const plotB = listPlotting.find((p) => p.id === b.idPlotting);
                        const kelasCompare = (plotA?.nama_kelas || "").localeCompare(
                          plotB?.nama_kelas || ""
                        );
                        if (kelasCompare !== 0) return kelasCompare;
                        const mapelCompare = (plotA?.nama_mapel || "").localeCompare(
                          plotB?.nama_mapel || ""
                        );
                        if (mapelCompare !== 0) return mapelCompare;
                        return a.nomorTugas - b.nomorTugas;
                      })
                      .map((t, index) => {
                        const infoPlot = listPlotting.find(
                          (p) => p.id === t.idPlotting
                        );
                        const kunciBaris = t.id || `${t.idPlotting}-${t.nomorTugas}-${index}`;

                        return (
                          <tr key={kunciBaris}>
                            <td className="p-3 font-medium">Tugas {t.nomorTugas}</td>
                            <td className="p-3">
                              {editNomorTugas === t.nomorTugas &&
                                (!t.idPlotting || t.idPlotting === plottingAktifSaatIni?.id || tugasTerfilterMapel.length === 1) ? (
                                <input
                                  type="text"
                                  value={editMateriTugas}
                                  onChange={(e) => setEditMateriTugas(e.target.value)}
                                  className="w-full border rounded px-2 py-1 text-sm bg-white"
                                />
                              ) : (
                                <div className="space-y-1">
                                  <div className="font-medium text-slate-800">{t.materi}</div>
                                  {t.uraian && (
                                    <p className="text-xs text-slate-600 whitespace-pre-line">
                                      {t.uraian}
                                    </p>
                                  )}
                                  {infoPlot && (
                                    <div className="text-[11px] text-blue-600 font-medium">
                                      {infoPlot.nama_mapel} • {infoPlot.nama_kelas}
                                    </div>
                                  )}
                                  {(t.fileUrl || t.linkUrl) && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {t.fileUrl && (
                                        <a
                                          href={t.fileUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded hover:bg-blue-100"
                                        >
                                          📎 {t.namaFile || "Lihat Lampiran"}
                                        </a>
                                      )}
                                      {parseDaftarLink(t.linkUrl).map((lnk, idx) => (
                                        <a
                                          key={idx}
                                          href={lnk.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded hover:bg-emerald-100"
                                        >
                                          🔗 {lnk.label}
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-right space-x-2">
                              {editNomorTugas === t.nomorTugas ? (
                                <>
                                  <button
                                    onClick={() => handleSimpanEditTugas(t)}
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
                                    onClick={() => handleHapusTugas(t)}
                                    className="text-xs text-red-600 hover:underline font-medium"
                                  >
                                    Hapus
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })

                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
