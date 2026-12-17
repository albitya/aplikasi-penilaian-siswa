'use client';
import React, { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { TahunPelajaran, PlottingMengajar, DataGuru, DataSekolah } from './types';

interface Props {
  guruAktif: DataGuru;
  tpAktif: TahunPelajaran | null;
  onUpdateAkademik: () => void;
}

export default function TabPengaturanAkademik({
  guruAktif,
  tpAktif,
  onUpdateAkademik,
}: Props) {
  const [listTp, setListTp] = useState<TahunPelajaran[]>([]);
  const [tpLokal, setTpLokal] = useState<TahunPelajaran | null>(tpAktif);
  const [namaTpBaru, setNamaTpBaru] = useState('');

  const [listPlotting, setListPlotting] = useState<PlottingMengajar[]>([]);
  const [namaMapelBaru, setNamaMapelBaru] = useState('');
  const [kelasTerpilih, setKelasTerpilih] = useState<string[]>([]);
  const [daftarKelasTersedia, setDaftarKelasTersedia] = useState<string[]>([]);
  const [kelasManual, setKelasManual] = useState('');
  const [loading, setLoading] = useState(false);

  // State Ubah PIN & Kelola Guru (Admin Sekolah)
  const [listGuru, setListGuru] = useState<DataGuru[]>([]);
  const [kodeGuruBaru, setKodeGuruBaru] = useState('');
  const [namaGuruBaru, setNamaGuruBaru] = useState('');
  const [pinGuruBaru, setPinGuruBaru] = useState('123456');
  const [isAdminBaru, setIsAdminBaru] = useState(false);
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

  // State Kelola Sekolah (Khusus Super Admin)
  const [listSekolah, setListSekolah] = useState<DataSekolah[]>([]);
  const [guruPerSekolah, setGuruPerSekolah] = useState<DataGuru[]>([]);
  const [statistikSekolah, setStatistikSekolah] = useState<
    Record<
      string,
      {
        siswa: number;
        plotting: number;
        tugas: number;
        asistensi: number;
        kehadiran: number;
      }
    >
  >({});
  const [kodeSekolahBaru, setKodeSekolahBaru] = useState('');
  const [namaSekolahBaru, setNamaSekolahBaru] = useState('');
  const [kodeAdminSekolahBaru, setKodeAdminSekolahBaru] = useState('admin');
  const [namaAdminSekolahBaru, setNamaAdminSekolahBaru] = useState('');
  const [pinAdminSekolahBaru, setPinAdminSekolahBaru] = useState('123456');


  const fetchData = async (targetTpId?: string) => {
    let queryTp = supabase
      .from('tahun_pelajaran')
      .select('*')
      .order('created_at', { ascending: false });

    if (guruAktif.sekolah_id) {
      queryTp = queryTp.eq('sekolah_id', guruAktif.sekolah_id);
    }

    const { data: dataTp, error: errTp } = await queryTp;
    if (errTp) return;

    const daftarTp = dataTp || [];
    setListTp(daftarTp);

    const aktif =
      daftarTp.find((t) => t.id === targetTpId) ||
      daftarTp.find((t) => t.id === tpAktif?.id) ||
      daftarTp.find((t) => t.is_active) ||
      daftarTp[0] ||
      null;

    setTpLokal(aktif);

    if (aktif) {
      const { data: dataPlot } = await supabase
        .from('plotting_mengajar')
        .select('*')
        .eq('id_tp', aktif.id)
        .eq('id_guru', guruAktif.id)
        .order('nama_mapel', { ascending: true });
      setListPlotting(dataPlot || []);

      if (guruAktif.is_admin || guruAktif.is_super_admin) {
        const { data: dataRombel } = await supabase
          .from('rombel_siswa')
          .select('nama_kelas')
          .eq('id_tp', aktif.id);

        let querySiswaLama = supabase.from('siswa').select('kelas');
        if (guruAktif.sekolah_id) {
          querySiswaLama = querySiswaLama.eq('sekolah_id', guruAktif.sekolah_id);
        }
        const { data: dataSiswaLama } = await querySiswaLama;

        const gabunganKelas = [
          ...(dataRombel || []).map((r) => r.nama_kelas),
          ...(dataSiswaLama || []).map((s) => s.kelas),
          ...(dataPlot || []).map((p) => p.nama_kelas),
        ].filter(Boolean);

        setDaftarKelasTersedia(Array.from(new Set(gabunganKelas)).sort());
      } else {
        const kelasMilikGuru = (dataPlot || [])
          .map((p) => p.nama_kelas)
          .filter(Boolean);

        setDaftarKelasTersedia(Array.from(new Set(kelasMilikGuru)).sort());
      }
    }

    if (guruAktif.is_admin) {
      let queryGuru = supabase
        .from('data_guru')
        .select('*')
        .order('created_at', { ascending: true });

      if (guruAktif.sekolah_id) {
        queryGuru = queryGuru.eq('sekolah_id', guruAktif.sekolah_id);
      }

      const { data: dataSemuaGuru } = await queryGuru;
      if (dataSemuaGuru) setListGuru(dataSemuaGuru);
    }

    if (guruAktif.is_super_admin) {
      const [
        resSekolah,
        resAllGuru,
        resAllSiswa,
        resAllMasterSiswa,
        resAllPlot,
        resAllTugas,
        resAllAsistensi,
        resAllKehadiran,
      ] = await Promise.all([
        supabase
          .from('data_sekolah')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase
          .from('data_guru')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase.from('siswa').select('*').range(0, 9999),
        supabase.from('master_siswa').select('*').range(0, 9999),
        supabase.from('plotting_mengajar').select('*').range(0, 9999),
        supabase.from('penugasan').select('*').range(0, 9999),
        supabase.from('log_asistensi').select('*').range(0, 9999),
        supabase.from('kehadiran').select('*').range(0, 9999),
      ]);

      if (resSekolah.data) setListSekolah(resSekolah.data);
      if (resAllGuru.data) setGuruPerSekolah(resAllGuru.data);

      const mapGuruKeSekolah: Record<string, string> = {};
      (resAllGuru.data || []).forEach((g: any) => {
        if (g.id && g.sekolah_id) mapGuruKeSekolah[String(g.id)] = String(g.sekolah_id);
        if (g.kode_guru && g.sekolah_id) mapGuruKeSekolah[String(g.kode_guru)] = String(g.sekolah_id);
      });

      const mapPlotKeSekolah: Record<string, string> = {};
      const stats: Record<
        string,
        {
          siswa: number;
          plotting: number;
          tugas: number;
          asistensi: number;
          kehadiran: number;
        }
      > = {};

      (resSekolah.data || []).forEach((s: any) => {
        stats[String(s.id)] = { siswa: 0, plotting: 0, tugas: 0, asistensi: 0, kehadiran: 0 };
      });

      // Hitung siswa dari master_siswa (jika ada) atau tabel siswa
      const sumberSiswa =
        (resAllMasterSiswa.data?.length || 0) > 0
          ? resAllMasterSiswa.data || []
          : resAllSiswa.data || [];

      sumberSiswa.forEach((sw: any) => {
        const sekId = String(sw.sekolah_id || '');
        if (sekId && stats[sekId]) {
          stats[sekId].siswa += 1;
        }
      });

      (resAllPlot.data || []).forEach((pl: any) => {
        const sekId = String(
          pl.sekolah_id ||
          mapGuruKeSekolah[String(pl.id_guru || pl.guru_id || pl.kode_guru || '')] ||
          ''
        );
        if (sekId && stats[sekId]) {
          mapPlotKeSekolah[String(pl.id)] = sekId;
          stats[sekId].plotting += 1;
        }
      });

      (resAllTugas.data || []).forEach((tg: any) => {
        const sekId = String(
          tg.sekolah_id || mapPlotKeSekolah[String(tg.id_plotting || '')] || ''
        );
        if (sekId && stats[sekId]) stats[sekId].tugas += 1;
      });

      (resAllAsistensi.data || []).forEach((as: any) => {
        const sekId = String(
          as.sekolah_id || mapPlotKeSekolah[String(as.id_plotting || '')] || ''
        );
        if (sekId && stats[sekId]) stats[sekId].asistensi += 1;
      });

      (resAllKehadiran.data || []).forEach((kh: any) => {
        const sekId = String(
          kh.sekolah_id || mapPlotKeSekolah[String(kh.id_plotting || '')] || ''
        );
        if (sekId && stats[sekId]) stats[sekId].kehadiran += 1;
      });

      setStatistikSekolah(stats);
    }

  };

  useEffect(() => {
    fetchData(tpAktif?.id);
  }, [tpAktif, guruAktif.id]);

  const handleTambahTp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaTpBaru.trim()) return;
    setLoading(true);
    const jadikanAktifOtomatis = listTp.length === 0;
    const { data, error } = await supabase
      .from('tahun_pelajaran')
      .insert([
        {
          nama_tp: namaTpBaru.trim(),
          is_active: jadikanAktifOtomatis,
          sekolah_id: guruAktif.sekolah_id || null,
        },
      ])
      .select()
      .single();

    if (error) {
      alert('Gagal menambah Tahun Pelajaran: ' + error.message);
    } else {
      setNamaTpBaru('');
      await fetchData(data?.id);
      onUpdateAkademik();
      alert('Tahun Pelajaran berhasil ditambahkan!');
    }
    setLoading(false);
  };

  const handleSetAktifTp = async (idTp: string) => {
    setLoading(true);
    let qReset = supabase
      .from('tahun_pelajaran')
      .update({ is_active: false })
      .neq('id', idTp);
    if (guruAktif.sekolah_id) {
      qReset = qReset.eq('sekolah_id', guruAktif.sekolah_id);
    }
    await qReset;

    await supabase.from('tahun_pelajaran').update({ is_active: true }).eq('id', idTp);
    await fetchData(idTp);
    onUpdateAkademik();
    alert('Tahun Pelajaran aktif berhasil diperbarui!');
    setLoading(false);
  };

  const toggleKelas = (kelas: string) => {
    setKelasTerpilih((prev) =>
      prev.includes(kelas) ? prev.filter((k) => k !== kelas) : [...prev, kelas]
    );
  };

  const handleTambahKelasManual = () => {
    const k = kelasManual.trim().toUpperCase();
    if (!k) return;
    if (!daftarKelasTersedia.includes(k)) {
      setDaftarKelasTersedia([...daftarKelasTersedia, k].sort());
    }
    if (!kelasTerpilih.includes(k)) {
      setKelasTerpilih([...kelasTerpilih, k]);
    }
    setKelasManual('');
  };

  const handleSimpanPlotting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tpLokal) {
      alert('Buat dan pilih Tahun Pelajaran terlebih dahulu di kolom kiri!');
      return;
    }
    if (!namaMapelBaru.trim() || kelasTerpilih.length === 0) {
      alert('Isi nama mata pelajaran dan pilih/centang minimal 1 kelas!');
      return;
    }
    setLoading(true);
    const payload = kelasTerpilih.map((kelas) => ({
      id_tp: tpLokal.id,
      id_guru: guruAktif.id,
      nama_mapel: namaMapelBaru.trim(),
      nama_kelas: kelas,
      is_sesi_aktif: false,
    }));

    const { error } = await supabase
      .from('plotting_mengajar')
      .upsert(payload, { onConflict: 'id_tp,nama_mapel,nama_kelas' });

    if (error) {
      alert('Gagal menyimpan plotting: ' + error.message);
    } else {
      setNamaMapelBaru('');
      setKelasTerpilih([]);
      await fetchData(tpLokal.id);
      onUpdateAkademik();
      alert('Plotting Mapel & Kelas berhasil disimpan!');
    }
    setLoading(false);
  };

  const handleToggleSesiLive = async (item: PlottingMengajar) => {
    if (!tpLokal) return;
    setLoading(true);
    await supabase
      .from('plotting_mengajar')
      .update({ is_sesi_aktif: false })
      .eq('id_tp', tpLokal.id)
      .eq('nama_kelas', item.nama_kelas);

    if (!item.is_sesi_aktif) {
      await supabase
        .from('plotting_mengajar')
        .update({ is_sesi_aktif: true })
        .eq('id', item.id);
    }

    await fetchData(tpLokal.id);
    onUpdateAkademik();
    setLoading(false);
  };

  const handleHapusPlotting = async (id: string) => {
    if (!confirm('Hapus plotting mapel & kelas ini?')) return;
    await supabase.from('plotting_mengajar').delete().eq('id', id);
    await fetchData(tpLokal?.id);
    onUpdateAkademik();
  };

  const handleResetPerPlotting = async (item: PlottingMengajar) => {
    const konfirmasi = prompt(
      `PERINGATAN: Semua data Kehadiran dan Nilai untuk mapel "${item.nama_mapel}" kelas "${item.nama_kelas}" akan dihapus permanen.\n\nKetik YA untuk melanjutkan:`
    );
    if (konfirmasi !== 'YA') return;

    setLoading(true);
    await supabase.from('log_asistensi').delete().eq('id_plotting', item.id);
    await supabase.from('kehadiran').delete().eq('id_plotting', item.id);
    onUpdateAkademik();
    alert(`Data nilai & kehadiran untuk ${item.nama_mapel} (${item.nama_kelas}) berhasil di-reset!`);
    setLoading(false);
  };

  const handleTambahAkunGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeGuruBaru.trim() || !namaGuruBaru.trim() || !pinGuruBaru.trim()) return;
    setLoading(true);
    const { error } = await supabase.from('data_guru').insert([
      {
        sekolah_id: guruAktif.sekolah_id || null,
        kode_guru: kodeGuruBaru.trim().toLowerCase(),
        nama_guru: namaGuruBaru.trim(),
        pin: pinGuruBaru.trim(),
        is_admin: isAdminBaru,
      },
    ]);
    if (error) {
      alert('Gagal menambah akun guru: ' + error.message);
    } else {
      setKodeGuruBaru('');
      setNamaGuruBaru('');
      setPinGuruBaru('123456');
      setIsAdminBaru(false);
      await fetchData(tpLokal?.id);
      alert('Akun guru baru berhasil ditambahkan!');
    }
    setLoading(false);
  };

  const handleToggleAdminGuru = async (g: DataGuru) => {
    if (g.id === guruAktif.id) {
      alert('Anda tidak dapat mengubah status Admin akun Anda sendiri.');
      return;
    }
    const statusTujuan = !g.is_admin;
    const pesan = statusTujuan
      ? `Jadikan "${g.nama_guru}" sebagai Admin? (Dapat memantau semua guru & mengelola akun)`
      : `Cabut hak akses Admin dari "${g.nama_guru}" dan kembalikan menjadi Guru Mapel?`;

    if (!confirm(pesan)) return;

    setLoading(true);
    const { error } = await supabase
      .from('data_guru')
      .update({ is_admin: statusTujuan })
      .eq('id', g.id);

    if (error) {
      alert('Gagal mengubah peran guru: ' + error.message);
    } else {
      await fetchData(tpLokal?.id);
    }
    setLoading(false);
  };

  const handleHapusAkunGuru = async (g: DataGuru) => {
    if (g.id === guruAktif.id) return;
    if (!confirm(`Hapus akun guru "${g.nama_guru}" (${g.kode_guru})?`)) return;
    await supabase.from('data_guru').delete().eq('id', g.id);
    await fetchData(tpLokal?.id);
  };

  const handleTambahSekolahBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    const kodeSek = kodeSekolahBaru.trim().toLowerCase().replace(/\s+/g, '');
    const namaSek = namaSekolahBaru.trim();
    const kodeAdm = kodeAdminSekolahBaru.trim().toLowerCase();
    const namaAdm = namaAdminSekolahBaru.trim();
    const pinAdm = pinAdminSekolahBaru.trim();

    if (!kodeSek || !namaSek || !kodeAdm || !namaAdm || !pinAdm) return;

    setLoading(true);
    const { data: sekData, error: errSek } = await supabase
      .from('data_sekolah')
      .insert([{ kode_sekolah: kodeSek, nama_sekolah: namaSek, is_active: true }])
      .select()
      .single();

    if (errSek || !sekData) {
      alert('Gagal membuat sekolah (kode sekolah sudah dipakai): ' + errSek?.message);
      setLoading(false);
      return;
    }

    const { error: errAdm } = await supabase.from('data_guru').insert([
      {
        sekolah_id: sekData.id,
        kode_guru: kodeAdm,
        nama_guru: namaAdm,
        pin: pinAdm,
        is_admin: true,
        is_super_admin: false,
      },
    ]);

    if (errAdm) {
      alert('Sekolah terbuat, namun gagal membuat Admin pertama: ' + errAdm.message);
    } else {
      setKodeSekolahBaru('');
      setNamaSekolahBaru('');
      setKodeAdminSekolahBaru('admin');
      setNamaAdminSekolahBaru('');
      setPinAdminSekolahBaru('123456');
      await fetchData(tpLokal?.id);
      alert(
        `Sekolah "${namaSek}" berhasil didaftarkan!\n\nInfo Login Admin Sekolah:\n• Kode Sekolah: ${kodeSek}\n• Kode Guru: ${kodeAdm}\n• PIN: ${pinAdm}`
      );
    }
    setLoading(false);
  };

  const handleToggleStatusSekolah = async (s: DataSekolah) => {
    if (s.id === guruAktif.sekolah_id) {
      alert('Anda tidak dapat menonaktifkan sekolah utama Anda sendiri.');
      return;
    }
    await supabase
      .from('data_sekolah')
      .update({ is_active: !s.is_active })
      .eq('id', s.id);
    await fetchData(tpLokal?.id);
  };

  const handleHapusSekolah = async (s: any) => {
    if (!guruAktif.is_super_admin) {
      alert('Akses ditolak: Hanya Super Admin yang dapat menghapus sekolah.');
      return;
    }

    if (s.id === guruAktif.sekolah_id) {
      alert('Anda tidak dapat menghapus sekolah utama Anda sendiri.');
      return;
    }

    const ketikKode = prompt(
      `PERINGATAN: Menghapus sekolah "${s.nama_sekolah}" akan menghapus seluruh akun guru dan data di dalamnya secara permanen.\n\nKetik "${s.kode_sekolah}" untuk melanjutkan:`
    );

    if (ketikKode !== s.kode_sekolah) {
      if (ketikKode !== null) {
        alert('Kode sekolah tidak cocok. Penghapusan dibatalkan.');
      }
      return;
    }

    setLoading(true);

    // 1. Bersihkan data terkait sekolah ini agar tidak kena error Foreign Key
    await supabase.from('data_guru').delete().eq('sekolah_id', s.id);
    await supabase.from('siswa').delete().eq('sekolah_id', s.id);
    await supabase.from('master_siswa').delete().eq('sekolah_id', s.id);

    // 2. Hapus sekolah dari tabel data_sekolah
    const { error } = await supabase
      .from('data_sekolah')
      .delete()
      .eq('id', s.id);

    if (error) {
      alert(
        'Gagal menghapus sekolah (masih ada data akademik terkait): ' +
        error.message
      );
    } else {
      await fetchData(tpLokal?.id);
      alert(`Sekolah "${s.nama_sekolah}" berhasil dihapus permanen.`);
    }

    setLoading(false);
  };

  const handleResetPinGuru = async (
    targetGuru: DataGuru,
    mode: 'admin' | 'super_admin' = 'admin'
  ) => {

    if (mode === 'admin') {
      if (!guruAktif.is_admin) {
        alert('Akses ditolak: Hanya Admin yang dapat mereset PIN.');
        return;
      }
      if (guruAktif.sekolah_id && targetGuru.sekolah_id !== guruAktif.sekolah_id) {
        alert('Akses ditolak: Anda hanya dapat mereset PIN guru di sekolah yang sama.');
        return;
      }
      if (targetGuru.id === guruAktif.id) {
        alert('Anda tidak dapat mereset PIN akun Anda sendiri dari menu ini.');
        return;
      }
    } else if (mode === 'super_admin') {
      if (!guruAktif.is_super_admin) {
        alert('Akses ditolak: Hanya Super Admin yang dapat melakukan tindakan ini.');
        return;
      }
    }

    const pesanKonfirmasi =
      mode === 'super_admin'
        ? `Yakin ingin mereset PIN Admin "${targetGuru.nama_guru}" (${targetGuru.kode_guru}) kembali ke 123456?`
        : `Yakin ingin mereset PIN "${targetGuru.nama_guru}" kembali ke 123456?`;

    if (!confirm(pesanKonfirmasi)) return;

    setLoading(true);

    let query = supabase
      .from('data_guru')
      .update({ pin: '123456' })
      .eq('id', targetGuru.id);

    if (mode === 'admin' && guruAktif.sekolah_id) {
      query = query.eq('sekolah_id', guruAktif.sekolah_id);
    }

    const { error } = await query;

    if (error) {
      alert('Gagal mereset PIN: ' + error.message);
    } else {
      await fetchData(tpLokal?.id);
      alert(`Berhasil! PIN untuk ${targetGuru.nama_guru} telah direset kembali ke 123456.`);
    }

    setLoading(false);
  };

  const handleToggleAdminSuperAdmin = async (targetGuru: DataGuru) => {
    if (!guruAktif.is_super_admin) {
      alert('Akses ditolak: Hanya Super Admin yang dapat melakukan tindakan ini.');
      return;
    }

    if (targetGuru.id === guruAktif.id) {
      alert('Anda tidak dapat mencabut status Admin akun Anda sendiri.');
      return;
    }

    const statusBaru = !targetGuru.is_admin;
    const pesanKonfirmasi = statusBaru
      ? `Jadikan "${targetGuru.nama_guru}" (${targetGuru.kode_guru}) sebagai Admin Sekolah?`
      : `Yakin ingin mencabut status Admin dari "${targetGuru.nama_guru}" (${targetGuru.kode_guru})? Akun akan kembali menjadi guru biasa.`;

    if (!confirm(pesanKonfirmasi)) return;

    setLoading(true);

    const { error } = await supabase
      .from('data_guru')
      .update({ is_admin: statusBaru })
      .eq('id', targetGuru.id);

    if (error) {
      alert('Gagal mengubah status Admin: ' + error.message);
    } else {
      await fetchData(tpLokal?.id);
      alert(
        statusBaru
          ? `Berhasil! ${targetGuru.nama_guru} sekarang menjadi Admin.`
          : `Berhasil! Status Admin ${targetGuru.nama_guru} telah dicabut.`
      );
    }

    setLoading(false);
  };

  const [intervalPredikat, setIntervalPredikat] = useState({
    A: { min: 90, max: 100 },
    B: { min: 80, max: 89 },
    C: { min: 70, max: 79 },
    D: { min: 0, max: 69 },
  });

  const [predikatDipilih, setPredikatDipilih] = useState<'A' | 'B' | 'C'>('A');

  useEffect(() => {
    const dataInterval = (tpLokal as any)?.interval_predikat;
    if (dataInterval) {
      setIntervalPredikat(dataInterval);
    }
  }, [tpLokal]);

  const handleUbahInterval = (
    huruf: 'A' | 'B' | 'C' | 'D',
    batas: 'min' | 'max',
    nilai: number
  ) => {
    setIntervalPredikat((prev) => ({
      ...prev,
      [huruf]: {
        ...prev[huruf],
        [batas]: nilai,
      },
    }));
  };

  const handleSimpanInterval = async () => {
    if (!tpLokal?.id) {
      alert('Pilih atau aktifkan Tahun Pelajaran terlebih dahulu.');
      return;
    }

    for (const h of ['A', 'B', 'C'] as const) {
      if (intervalPredikat[h].min > intervalPredikat[h].max) {
        alert(`Nilai Minimal predikat ${h} tidak boleh lebih besar dari Maksimal.`);
        return;
      }
    }

    // Otomatis sesuaikan batas maksimal D tepat di bawah minimal C
    const intervalFinal = {
      ...intervalPredikat,
      D: {
        min: 0,
        max: Math.max(0, intervalPredikat.C.min - 1),
      },
    };
    setIntervalPredikat(intervalFinal);

    setLoading(true);
    const { error } = await supabase
      .from('tahun_pelajaran')
      .update({ interval_predikat: intervalFinal })
      .eq('id', tpLokal.id);

    if (error) {
      alert('Gagal menyimpan interval predikat: ' + error.message);
    } else {
      await fetchData(tpLokal.id);
      onUpdateAkademik();
      alert('Standar Interval Predikat berhasil disimpan!');
    }
    setLoading(false);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
      {/* KOLOM KIRI: TAHUN PELAJARAN & KEAMANAN PIN */}
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-800 mb-4">
            1. Tahun Pelajaran & Semester
          </h2>
          <form onSubmit={handleTambahTp} className="flex gap-2 mb-4">
            <input
              type="text"
              placeholder="Contoh: 2026/2027 - Genap"
              value={namaTpBaru}
              onChange={(e) => setNamaTpBaru(e.target.value)}
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              Tambah
            </button>
          </form>

          <div className="space-y-2">
            {listTp.map((tp) => (
              <div
                key={tp.id}
                className={`flex items-center justify-between p-3 rounded-lg border ${tp.is_active
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
                  }`}
              >
                <div>
                  <span className="font-semibold text-sm text-slate-800">
                    {tp.nama_tp}
                  </span>
                  {tp.is_active && (
                    <span className="ml-2 text-xs bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                      Aktif
                    </span>
                  )}
                </div>
                {!tp.is_active && (
                  <button
                    onClick={() => handleSetAktifTp(tp.id)}
                    className="text-xs bg-white border border-slate-300 px-3 py-1 rounded hover:bg-slate-100"
                  >
                    Jadikan Aktif
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* KARTU INTERVAL PREDIKAT NILAI (3 KOLOM) */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-800 mb-1">
            Interval Predikat Nilai
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Pilih predikat A, B, atau C untuk mengatur batas nilai minimal dan maksimal. Predikat D otomatis menyesuaikan di bawah nilai minimal C.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1.5">
                Interval Predikat (Min – Max)
              </label>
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
                  value={intervalPredikat[predikatDipilih]?.min ?? 0}
                  onChange={(e) =>
                    handleUbahInterval(
                      predikatDipilih,
                      'min',
                      Number(e.target.value)
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-center font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />

                {/* Kolom 3: Nilai Maksimal */}
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Max"
                  value={intervalPredikat[predikatDipilih]?.max ?? 0}
                  onChange={(e) =>
                    handleUbahInterval(
                      predikatDipilih,
                      'max',
                      Number(e.target.value)
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-center font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSimpanInterval}
              disabled={loading}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 w-full sm:w-auto sm:self-stretch flex items-center justify-center cursor-pointer"
            >
              {loading ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </div>
      </div>

      {/* KOLOM KANAN: PLOTTING MAPEL & KELAS */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-1">
          3. Plotting Mapel & Kelas
        </h2>

        <p className="text-xs text-slate-500 mb-4">
          Guru: <strong>{guruAktif.nama_guru}</strong> • TP:{' '}
          <strong className="text-blue-700">{tpLokal?.nama_tp || '-'}</strong>
        </p>

        <form
          onSubmit={handleSimpanPlotting}
          className="space-y-3 mb-6 bg-slate-50 p-4 rounded-lg border border-slate-200"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Mata Pelajaran
            </label>
            <input
              type="text"
              placeholder="Contoh: TITL - Sistem Kendali"
              value={namaMapelBaru}
              onChange={(e) => setNamaMapelBaru(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih Kelas untuk Mapel Ini:
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {daftarKelasTersedia.map((kls) => (
                <button
                  type="button"
                  key={kls}
                  onClick={() => toggleKelas(kls)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition ${kelasTerpilih.includes(kls)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                >
                  {kelasTerpilih.includes(kls) ? `✓ ${kls}` : kls}
                </button>
              ))}
            </div>

            <div className="flex gap-2 mt-2">
              <input
                type="text"
                placeholder="Tambah kelas baru (mis: 11 TITL 1)"
                value={kelasManual}
                onChange={(e) => setKelasManual(e.target.value)}
                className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
              />
              <button
                type="button"
                onClick={handleTambahKelasManual}
                className="bg-slate-200 text-slate-700 px-3 py-1 rounded text-xs font-medium hover:bg-slate-300"
              >
                + Kelas
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-emerald-700"
          >
            Simpan Plotting Mapel & Kelas
          </button>
        </form>

        <h3 className="text-sm font-bold text-slate-700 mb-2">
          Daftar Mapel & Kelas Anda
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Mata Pelajaran</th>
                <th className="py-2">Kelas</th>
                <th className="py-2 text-center">Sesi HP Siswa</th>
                <th className="py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {listPlotting.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-400">
                    Belum ada plotting mapel Anda di tahun pelajaran ini.
                  </td>
                </tr>
              ) : (
                listPlotting.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-800">
                      {item.nama_mapel}
                    </td>
                    <td className="py-2 font-semibold text-blue-700">
                      {item.nama_kelas}
                    </td>
                    <td className="py-2 text-center">
                      <button
                        onClick={() => handleToggleSesiLive(item)}
                        className={`px-2.5 py-1 rounded-full font-semibold transition ${item.is_sesi_aktif
                          ? 'bg-emerald-600 text-white animate-pulse'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                      >
                        {item.is_sesi_aktif ? '● LIVE AKTIF' : 'Aktifkan Sesi'}
                      </button>
                    </td>
                    <td className="py-2 text-right space-x-2">
                      <button
                        onClick={() => handleResetPerPlotting(item)}
                        className="text-amber-600 hover:underline"
                      >
                        Reset Nilai
                      </button>
                      <button
                        onClick={() => handleHapusPlotting(item.id)}
                        className="text-red-500 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {guruAktif.is_admin && (
        <div className="md:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-blue-200">
          <h2 className="text-lg font-bold text-slate-800 mb-1">4. Kelola Akun Rekan Guru (Khusus Admin)</h2>
          <p className="text-xs text-slate-500 mb-4">
            Tambahkan akun login untuk rekan guru lain agar masing-masing dapat mengelola mata pelajaran dan PIN-nya sendiri.
          </p>

          <form onSubmit={handleTambahAkunGuru} className="space-y-3 mb-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Kode Login (mis: budi)"
                value={kodeGuruBaru}
                onChange={(e) => setKodeGuruBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <input
                type="text"
                placeholder="Nama Lengkap & Gelar"
                value={namaGuruBaru}
                onChange={(e) => setNamaGuruBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <input
                type="text"
                placeholder="PIN Awal (mis: 123456)"
                value={pinGuruBaru}
                onChange={(e) => setPinGuruBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold"
              >
                + Tambah Guru
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={isAdminBaru}
                onChange={(e) => setIsAdminBaru(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
              />
              <span>
                <strong>Jadikan Admin</strong> (dapat memantau semua guru & mengelola akun)
              </span>
            </label>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Kode Login</th>
                  <th className="py-2">Nama Guru</th>
                  <th className="py-2">Peran</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {listGuru.map((g) => (
                  <tr key={g.id} className="border-b border-slate-100">
                    <td className="py-2 font-bold text-blue-700">{g.kode_guru}</td>
                    <td className="py-2 font-medium text-slate-800">{g.nama_guru}</td>
                    <td className="py-2">
                      {g.is_admin ? (
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                          Admin
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                          Guru Mapel
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right space-x-3">
                      {g.id !== guruAktif.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleAdminGuru(g)}
                            className={
                              'hover:underline font-medium ' +
                              (g.is_admin ? 'text-amber-600' : 'text-blue-600')
                            }
                          >
                            {g.is_admin ? 'Cabut Admin' : 'Jadikan Admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPinGuru(g, 'admin')}
                            disabled={loading}
                            className="text-orange-600 hover:text-orange-700 hover:underline font-medium"
                          >
                            Reset PIN
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHapusAkunGuru(g)}
                            className="text-rose-600 hover:underline font-medium"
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
      )}

      {guruAktif.is_super_admin && (
        <div className="md:col-span-2 bg-white p-6 rounded-xl shadow-sm border-2 border-indigo-300">
          <h2 className="text-lg font-bold text-indigo-900 mb-1">
            5. Kelola Sekolah Terdaftar (Khusus Super Admin)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Daftarkan sekolah baru beserta akun Admin pertamanya. Data tiap sekolah terisolasi penuh dan tidak dapat saling diakses.
          </p>

          <form
            onSubmit={handleTambahSekolahBaru}
            className="space-y-3 mb-5 bg-indigo-50/50 p-4 rounded-lg border border-indigo-200"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Sekolah (tanpa spasi)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: smkn2gowa"
                  value={kodeSekolahBaru}
                  onChange={(e) => setKodeSekolahBaru(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Sekolah
                </label>
                <input
                  type="text"
                  placeholder="Contoh: SMKN 2 Gowa"
                  value={namaSekolahBaru}
                  onChange={(e) => setNamaSekolahBaru(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
              <input
                type="text"
                placeholder="Kode Admin (mis: admin)"
                value={kodeAdminSekolahBaru}
                onChange={(e) => setKodeAdminSekolahBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <input
                type="text"
                placeholder="Nama Admin Sekolah"
                value={namaAdminSekolahBaru}
                onChange={(e) => setNamaAdminSekolahBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <input
                type="text"
                placeholder="PIN Awal Admin"
                value={pinAdminSekolahBaru}
                onChange={(e) => setPinAdminSekolahBaru(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold"
              >
                + Daftarkan Sekolah
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Kode Sekolah</th>
                  <th className="py-2">Nama Sekolah</th>
                  <th className="py-2">Daftar Guru Terdaftar</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {listSekolah.map((s) => {
                  const daftarGuruSekolahIni = guruPerSekolah.filter(
                    (g) => g.sekolah_id === s.id
                  );

                  return (
                    <tr key={s.id} className="border-b border-slate-100 align-top">
                      <td className="py-2.5 font-bold text-indigo-700">
                        {s.kode_sekolah}
                      </td>
                      <td className="py-2.5 font-medium text-slate-800">
                        {s.nama_sekolah}
                      </td>
                      <td className="py-2.5">
                        <div className="font-semibold text-slate-700 mb-1">
                          Total: {daftarGuruSekolahIni.length} Guru
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {daftarGuruSekolahIni.map((g) => (
                            <span
                              key={g.id}
                              className={
                                'group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border transition ' +
                                (g.is_admin
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200 font-medium'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40')
                              }
                            >
                              <span>
                                {g.nama_guru} ({g.kode_guru})
                                {g.is_admin ? ' • Admin' : ''}
                              </span>

                              {guruAktif.is_super_admin && g.is_admin && (
                                <span className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    onClick={() => handleResetPinGuru(g, 'super_admin')}
                                    disabled={loading}
                                    className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold text-[10px] transition"
                                    title={'Reset PIN Admin ' + g.nama_guru + ' ke 123456'}
                                  >
                                    Reset PIN
                                  </button>

                                  {g.id !== guruAktif.id && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAdminSuperAdmin(g)}
                                      disabled={loading}
                                      className="px-1.5 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 font-semibold text-[10px] transition"
                                      title={'Cabut status Admin ' + g.nama_guru}
                                    >
                                      Cabut Admin
                                    </button>
                                  )}
                                </span>
                              )}

                              {guruAktif.is_super_admin && !g.is_admin && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleAdminSuperAdmin(g)}
                                  disabled={loading}
                                  className="ml-1 px-1.5 py-0.5 rounded text-emerald-700 bg-emerald-100/70 hover:bg-emerald-200 font-semibold text-[10px] opacity-60 group-hover:opacity-100 transition"
                                  title={'Jadikan ' + g.nama_guru + ' sebagai Admin'}
                                >
                                  + Admin
                                </button>
                              )}
                            </span>
                          ))}


                        </div>
                      </td>
                      <td className="py-2.5">
                        {s.is_active ? (
                          <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                            Aktif
                          </span>
                        ) : (
                          <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full font-semibold">
                            Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {s.id !== guruAktif.sekolah_id && (
                          <div className="inline-flex flex-col items-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleStatusSekolah(s)}
                              disabled={loading}
                              className={
                                'hover:underline font-medium ' +
                                (s.is_active ? 'text-amber-600' : 'text-emerald-600')
                              }
                            >
                              {s.is_active ? 'Nonaktifkan' : 'Aktifkan Kembali'}
                            </button>

                            {!s.is_active && (
                              <button
                                type="button"
                                onClick={() => handleHapusSekolah(s)}
                                disabled={loading}
                                className="text-rose-600 hover:text-rose-700 hover:underline font-semibold text-[11px]"
                                title={`Hapus permanen ${s.nama_sekolah}`}
                              >
                                Hapus Permanen
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MONITORING AKTIVITAS GLOBAL SEKOLAH */}
          <div className="mt-6 pt-5 border-t border-indigo-200">
            <h3 className="text-sm font-bold text-indigo-900 mb-1">
              6. Monitoring Aktivitas Penggunaan Tiap Sekolah
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Ringkasan agregat aktivitas pembelajaran (hanya menampilkan jumlah aktivitas tanpa membuka data nilai sensitif).
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2 px-2">Sekolah</th>
                    <th className="py-2 px-2 text-center">Guru</th>
                    <th className="py-2 px-2 text-center">Siswa</th>
                    <th className="py-2 px-2 text-center">Kelas/Mapel</th>
                    <th className="py-2 px-2 text-center">Tugas</th>
                    <th className="py-2 px-2 text-center">Penilaian</th>
                    {/* <th className="py-2 px-2 text-center">Presensi</th> */}
                    {/* <th className="py-2 px-2 text-right">Keaktifan</th> */}
                  </tr>
                </thead>
                <tbody>
                  {listSekolah.map((s) => {
                    const jmlGuru = guruPerSekolah.filter(
                      (g) => g.sekolah_id === s.id
                    ).length;
                    const st = statistikSekolah[s.id] || {
                      siswa: 0,
                      plotting: 0,
                      tugas: 0,
                      asistensi: 0,
                      kehadiran: 0,
                    };
                    const totalAktivitas =
                      st.plotting + st.tugas + st.asistensi + st.kehadiran;

                    return (
                      <tr key={s.id} className="border-b border-slate-100">
                        <td className="py-2 px-2">
                          <div className="font-bold text-slate-800">{s.nama_sekolah}</div>
                          <div className="text-[10px] text-indigo-600 font-medium">
                            {s.kode_sekolah}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-medium">{jmlGuru}</td>
                        <td className="py-2 px-2 text-center font-medium">{st.siswa}</td>
                        <td className="py-2 px-2 text-center font-medium">{st.plotting}</td>
                        <td className="py-2 px-2 text-center font-medium">{st.tugas}</td>
                        <td className="py-2 px-2 text-center font-medium">{st.asistensi}</td>
                        <td className="py-2 px-2 text-center font-medium">{st.kehadiran}</td>
                        <td className="py-2 px-2 text-right">
                          {totalAktivitas > 0 ? (
                            <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-semibold">
                              Aktif Digunakan
                            </span>
                          ) : (
                            <span className="bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full text-[10px]">
                              Belum Ada Aktivitas
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>

  );
}
