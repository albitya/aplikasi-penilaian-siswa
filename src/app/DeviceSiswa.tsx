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
  const [sudahCekSesi, setSudahCekSesi] = useState(false);
  const [errorLogin, setErrorLogin] = useState("");

  useEffect(() => {
    try {
      const tersimpan = localStorage.getItem("simonas_siswa_aktif_id");
      if (tersimpan) {
        const idNum = Number(tersimpan);
        if (!Number.isNaN(idNum) && idNum > 0) {
          setSiswaAktifId(idNum);
        }
      }
    } catch { }
    setSudahCekSesi(true);
  }, []);

  useEffect(() => {
    if (!sudahCekSesi) return;
    try {
      if (siswaAktifId) {
        localStorage.setItem("simonas_siswa_aktif_id", String(siswaAktifId));
      } else {
        localStorage.removeItem("simonas_siswa_aktif_id");
      }
    } catch { }
  }, [siswaAktifId, sudahCekSesi]);

  const [tugasDipilih, setTugasDipilih] = useState<number | "">("");
  const [modeKumpulTugas, setModeKumpulTugas] = useState<"file" | "link">("file");
  const [fileTugasDipilih, setFileTugasDipilih] = useState<File | null>(null);
  const [linkTugasInput, setLinkTugasInput] = useState("");
  const [sedangMengunggah, setSedangMengunggah] = useState(false);
  const [tpAktif, setTpAktif] = useState<TahunPelajaran | null>(null);
  const [kelasAktifSiswa, setKelasAktifSiswa] = useState<string>("");
  const [mapelKelasSiswa, setMapelKelasSiswa] = useState<PlottingMengajar[]>([]);
  const [plottingTerpilih, setPlottingTerpilih] =
    useState<PlottingMengajar | null>(null);

  const siswaAktif = daftarSiswa.find((s) => s.id === siswaAktifId) || null;
  const [tanggalPertemuan, setTanggalPertemuan] = useState<
    Record<number, string>
  >({});
  const [bobot, setBobot] = useState({
    kehadiran: 10,
    tugas: 20,
    uts: 30,
    uas: 40,
  });
  const [kktp, setKktp] = useState({
    batasMinimal: 75,
    labelKetercapaian: "Tuntas",
  });
  const [nilaiUjian, setNilaiUjian] = useState<
    Record<number, { uts?: string; uas?: string }>
  >({});

  useEffect(() => {
    if (!plottingTerpilih?.id) return;
    let aktif = true;

    const idPlot = plottingTerpilih.id;
    const kunciPlotting = `tgl_pertemuan_${idPlot}`;
    const kunciBobot = `bobot_nilai_${idPlot}`;
    const kunciKktp = `kktp_nilai_${idPlot}`;
    const kunciUjian = `nilai_ujian_${idPlot}`;

    const muatPengaturanNilai = async () => {
      try {
        const lokalTgl = localStorage.getItem(kunciPlotting);
        setTanggalPertemuan(lokalTgl ? JSON.parse(lokalTgl) : {});

        const lokalBobot = localStorage.getItem(kunciBobot);
        setBobot(
          lokalBobot
            ? JSON.parse(lokalBobot)
            : { kehadiran: 10, tugas: 20, uts: 30, uas: 40 }
        );

        const lokalKktp = localStorage.getItem(kunciKktp);
        setKktp(
          lokalKktp
            ? JSON.parse(lokalKktp)
            : { batasMinimal: 75, labelKetercapaian: "Tuntas" }
        );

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

    muatPengaturanNilai();
    return () => {
      aktif = false;
    };
  }, [plottingTerpilih?.id]);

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
                placeholder="Masukkan 10 digit NISN Anda"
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
              Login
            </button>

            <p className="text-center text-xs text-slate-400 mt-4">
              Created by: Albitya Technology
            </p>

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
    plottingTerpilih ? t.idPlotting === plottingTerpilih.id : false
  );

  const tugasTuntas = riwayatSiswaAktif.filter((d) => d.status === "Tuntas");
  const totalTugasMapelIni = tugasSesuaiMapelSiswa.length;

  const totalNilaiTugas = tugasTuntas.reduce(
    (acc, cur) => acc + Number(cur.nilaiAngka || 0),
    0
  );
  const nilaiTugas =
    totalTugasMapelIni > 0
      ? Math.round((totalNilaiTugas / totalTugasMapelIni) * 10) / 10
      : 0;

  const jumlahTanggalTerisi = Object.values(tanggalPertemuan).filter(
    (tgl) => typeof tgl === "string" && tgl.trim() !== ""
  ).length;

  const pertemuanUnikAbsen = new Set(
    dataKehadiran
      .filter(
        (k) =>
          (plottingTerpilih ? k.idPlotting === plottingTerpilih.id : false) &&
          k.tanggal.startsWith("P-")
      )
      .map((k) => k.tanggal)
  ).size;

  const totalPertemuanAktif =
    jumlahTanggalTerisi > 0 ? jumlahTanggalTerisi : pertemuanUnikAbsen;

  const nilaiKehadiran =
    totalPertemuanAktif > 0
      ? Math.min(
        100,
        Math.round((jmlHadir / totalPertemuanAktif) * 100 * 10) / 10
      )
      : 0;

  const utsStr = nilaiUjian[siswaAktif.id]?.uts ?? "";
  const uasStr = nilaiUjian[siswaAktif.id]?.uas ?? "";
  const nilaiUts = utsStr !== "" ? Number(utsStr) || 0 : 0;
  const nilaiUas = uasStr !== "" ? Number(uasStr) || 0 : 0;

  const skorAkhirMentah =
    (nilaiKehadiran * Number(bobot.kehadiran)) / 100 +
    (nilaiTugas * Number(bobot.tugas)) / 100 +
    (nilaiUts * Number(bobot.uts)) / 100 +
    (nilaiUas * Number(bobot.uas)) / 100;

  const nilaiAkhirAngka = Math.round(skorAkhirMentah * 100) / 100;
  const isTercapai = nilaiAkhirAngka >= Number(kktp.batasMinimal || 0);
  const statusKktp = isTercapai
    ? kktp.labelKetercapaian
    : `Belum ${kktp.labelKetercapaian}`;

  const nomorTuntasSiswa = tugasTuntas.map((d) => d.tugasKe);
  const pilihanTugasTersedia = tugasSesuaiMapelSiswa.filter(
    (t) => !nomorTuntasSiswa.includes(t.nomorTugas)
  );
  const nomorTerpilihFinal =
    tugasDipilih !== "" &&
      pilihanTugasTersedia.some((t) => t.nomorTugas === tugasDipilih)
      ? tugasDipilih
      : pilihanTugasTersedia[0]?.nomorTugas || "";
  const parseDaftarLink = (raw?: string): { label: string; url: string }[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((item) => item?.url);
    } catch { }
    return [{ label: "Buka Tautan Materi", url: raw }];
  };

  const tugasObjekTerpilih = pilihanTugasTersedia.find(
    (t) => t.nomorTugas === nomorTerpilihFinal
  );
  const materiOtomatis = tugasObjekTerpilih?.materi || "";

  const sedangMenungguRespon = riwayatSiswaAktif.some(
    (d) =>
      d.tugasKe === Number(nomorTerpilihFinal) &&
      d.responGuru === "Menunggu Respon"
  );

  const sesiLiveAktif = mapelKelasSiswa.find((m) => m.is_sesi_aktif);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomorTerpilihFinal || !siswaAktif || sedangMenungguRespon || sedangMengunggah) return;

    setSedangMengunggah(true);
    let uploadedFileUrl: string | null = null;
    let namaFileAsli: string | null = null;

    try {
      if (modeKumpulTugas === "file" && fileTugasDipilih) {
        if (fileTugasDipilih.size > 1.5 * 1024 * 1024) {
          alert("Ukuran file maksimal 2 MB.");
          setSedangMengunggah(false);
          return;
        }

        const ekstensi = fileTugasDipilih.name.split(".").pop() || "bin";
        const namaBersih = (siswaAktif.nama || `siswa_${siswaAktif.id}`)
          .trim()
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
        const kelasBersih = (kelasAktifSiswa || siswaAktif.kelas || "")
          .trim()
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
                const tgl = new Date();
        const kodeWaktu = `${String(tgl.getDate()).padStart(2, "0")}${String(tgl.getMonth() + 1).padStart(2, "0")}${String(tgl.getFullYear()).slice(-2)}`;
        const namaUnik = `${namaBersih}${kelasBersih ? `_${kelasBersih}` : ""}_Tugas${nomorTerpilihFinal}_${kodeWaktu}.${ekstensi}`;

        const { error: uploadError } = await supabase.storage
          .from("tugas_siswa")
          .upload(namaUnik, fileTugasDipilih, { upsert: true });

        if (uploadError) {
          throw new Error("Gagal mengunggah file: " + uploadError.message);
        }

        const { data: urlData } = supabase.storage
          .from("tugas_siswa")
          .getPublicUrl(namaUnik);

        uploadedFileUrl = urlData.publicUrl;
        namaFileAsli = fileTugasDipilih.name;
      }

      const linkBersih =
        modeKumpulTugas === "link" && linkTugasInput.trim() !== ""
          ? linkTugasInput.trim()
          : null;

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
        fileTugasUrl: uploadedFileUrl,
        linkTugasEksternal: linkBersih,
        namaFileAsli: namaFileAsli,
      });

      setFileTugasDipilih(null);
      setLinkTugasInput("");
      alert("Pengajuan asistensi & lampiran tugas berhasil dikirim!");
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSedangMengunggah(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* HEADER APLIKASI SISWA */}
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
          Created by: Albitya Technology
        </div>

      </header>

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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition text-left ${plottingTerpilih?.id === m.id
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-white text-blue-800 border-blue-200 hover:bg-blue-100"
                        }`}
                    >
                      <div>{m.nama_mapel}</div>
                      {m.data_guru?.nama_guru && (
                        <div
                          className={`text-[10px] font-normal ${plottingTerpilih?.id === m.id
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

        <div
          className={`bg-white p-4 rounded-xl shadow-sm border-l-4 flex flex-col justify-center ${isTercapai ? "border-emerald-500" : "border-rose-500"
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500 font-semibold uppercase">
              Nilai Akhir (Sementara)
            </p>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isTercapai
                ? "bg-emerald-100 text-emerald-800"
                : "bg-rose-100 text-rose-800"
                }`}
            >
              {statusKktp}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span
              className={`text-2xl font-bold ${isTercapai ? "text-emerald-700" : "text-rose-700"
                }`}
            >
              {nilaiAkhirAngka}
            </span>
            <span className="text-xs text-slate-600">
              ({tugasTuntas.length} dari {totalTugasMapelIni} Tugas Tuntas)
            </span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>
              Kehadiran: <strong className="text-slate-700">{nilaiKehadiran}</strong>
            </span>
            <span>
              Tugas: <strong className="text-slate-700">{nilaiTugas}</strong>
            </span>
            <span>
              UTS: <strong className="text-slate-700">{utsStr !== "" ? nilaiUts : "-"}</strong>
            </span>
            <span>
              UAS: <strong className="text-slate-700">{uasStr !== "" ? nilaiUas : "-"}</strong>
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
              <div className="sm:col-span-3 space-y-2">
                <div>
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

                {tugasObjekTerpilih?.uraian && (
                  <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg">
                    <span className="block text-[11px] font-semibold text-amber-800 mb-0.5">
                      Uraian / Instruksi Tugas:
                    </span>
                    <p className="text-xs text-slate-700 whitespace-pre-line">
                      {tugasObjekTerpilih.uraian}
                    </p>
                  </div>
                )}

                {(tugasObjekTerpilih?.fileUrl || tugasObjekTerpilih?.linkUrl) && (
                  <div className="flex flex-wrap items-center gap-2 p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg">
                    <span className="text-xs font-medium text-blue-800">
                      Lampiran Tugas dari Guru:
                    </span>
                    {tugasObjekTerpilih.fileUrl && (
                      <a
                        href={tugasObjekTerpilih.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold bg-blue-600 text-white px-3 py-1 rounded-md hover:bg-blue-700 transition"
                      >
                        📎 {tugasObjekTerpilih.namaFile || "Unduh File Materi"}
                      </a>
                    )}
                    {parseDaftarLink(tugasObjekTerpilih.linkUrl).map((lnk, idx) => (
                      <a
                        key={idx}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-600 text-white px-3 py-1 rounded-md hover:bg-emerald-700 transition"
                      >
                        🔗 {lnk.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {/* LAMPIRAN TUGAS SISWA (FILE ATAU LINK GDRIVE/YOUTUBE) */}
            {/* LAMPIRAN TUGAS SISWA (FILE ATAU LINK GDRIVE/YOUTUBE) */}
            {!sedangMenungguRespon && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Lampiran Hasil Tugas (Opsional)
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setModeKumpulTugas("file")}
                      className={`px-3 py-1.5 rounded-md font-medium transition ${modeKumpulTugas === "file"
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100"
                        }`}
                    >
                      📎 Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setModeKumpulTugas("link")}
                      className={`px-3 py-1.5 rounded-md font-medium transition ${modeKumpulTugas === "link"
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100"
                        }`}
                    >
                      🔗 Link Drive / YouTube
                    </button>
                  </div>
                </div>

                {modeKumpulTugas === "file" ? (
                  <div key="wrapper-file">
                    <input
                      key="input-file-tugas"
                      type="file"
                      accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
                      onChange={(e) => setFileTugasDipilih(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Format: Foto, PDF, Word, Excel, PPT, atau ZIP (Maks. 1,5 MB).
                    </p>
                  </div>
                ) : (
                  <div key="wrapper-link">
                    <input
                      key="input-link-tugas"
                      type="url"
                      placeholder="https://google.com... atau https://youtu.be..."
                      value={linkTugasInput ?? ""}
                      onChange={(e) => setLinkTugasInput(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Pastikan akses link Google Drive sudah diatur ke &ldquo;Siapa saja yang memiliki link&rdquo;.
                    </p>
                  </div>
                )}
              </div>
            )}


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
                        Nilai: {item.nilaiAngka}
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
                        className={`px-2 py-1 rounded text-xs font-medium ${item.status === "Tuntas"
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
                      {item.nilaiAngka !== "-" ? item.nilaiAngka : "-"}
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
