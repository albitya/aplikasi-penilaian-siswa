'use client';
import React, { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { TahunPelajaran, PlottingMengajar, DataGuru } from './types';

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

  // State Ubah PIN & Kelola Guru (Admin)
  const [pinBaru, setPinBaru] = useState('');
  const [konfirmasiPinBaru, setKonfirmasiPinBaru] = useState('');
  const [listGuru, setListGuru] = useState<DataGuru[]>([]);
  const [kodeGuruBaru, setKodeGuruBaru] = useState('');
  const [namaGuruBaru, setNamaGuruBaru] = useState('');
  const [pinGuruBaru, setPinGuruBaru] = useState('123456');

  const fetchData = async (targetTpId?: string) => {
    const { data: dataTp, error: errTp } = await supabase
      .from('tahun_pelajaran')
      .select('*')
      .order('created_at', { ascending: false });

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

      const { data: dataRombel } = await supabase
        .from('rombel_siswa')
        .select('nama_kelas')
        .eq('id_tp', aktif.id);

      const { data: dataSiswaLama } = await supabase
        .from('siswa')
        .select('kelas');

      const gabunganKelas = [
        ...(dataRombel || []).map((r) => r.nama_kelas),
        ...(dataSiswaLama || []).map((s) => s.kelas),
        ...(dataPlot || []).map((p) => p.nama_kelas),
      ].filter(Boolean);

      setDaftarKelasTersedia(Array.from(new Set(gabunganKelas)).sort());
    }

    if (guruAktif.is_admin) {
      const { data: dataSemuaGuru } = await supabase
        .from('data_guru')
        .select('*')
        .order('created_at', { ascending: true });
      if (dataSemuaGuru) setListGuru(dataSemuaGuru);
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
      .insert([{ nama_tp: namaTpBaru.trim(), is_active: jadikanAktifOtomatis }])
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
    await supabase.from('tahun_pelajaran').update({ is_active: false }).neq('id', idTp);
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

  const handleSimpanPinBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    const bersih = pinBaru.trim();
    if (bersih.length < 4) {
      alert('PIN baru minimal terdiri dari 4 angka/karakter!');
      return;
    }
    if (bersih !== konfirmasiPinBaru.trim()) {
      alert('Konfirmasi PIN tidak cocok! Periksa kembali.');
      return;
    }

    setLoading(true);
    const { error } = await supabase
      .from('data_guru')
      .update({ pin: bersih })
      .eq('id', guruAktif.id);

    if (error) {
      alert('Gagal mengubah PIN Guru: ' + error.message);
    } else {
      setPinBaru('');
      setKonfirmasiPinBaru('');
      alert(`PIN untuk akun ${guruAktif.nama_guru} berhasil diubah!`);
    }
    setLoading(false);
  };

  const handleTambahAkunGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeGuruBaru.trim() || !namaGuruBaru.trim() || !pinGuruBaru.trim()) return;
    setLoading(true);
    const { error } = await supabase.from('data_guru').insert([
      {
        kode_guru: kodeGuruBaru.trim().toLowerCase(),
        nama_guru: namaGuruBaru.trim(),
        pin: pinGuruBaru.trim(),
        is_admin: false,
      },
    ]);
    if (error) {
      alert('Gagal menambah akun guru (kode sudah dipakai): ' + error.message);
    } else {
      setKodeGuruBaru('');
      setNamaGuruBaru('');
      setPinGuruBaru('123456');
      await fetchData(tpLokal?.id);
      alert('Akun guru baru berhasil ditambahkan!');
    }
    setLoading(false);
  };

  const handleHapusAkunGuru = async (g: DataGuru) => {
    if (g.id === guruAktif.id) return;
    if (!confirm(`Hapus akun guru "${g.nama_guru}" (${g.kode_guru})?`)) return;
    await supabase.from('data_guru').delete().eq('id', g.id);
    await fetchData(tpLokal?.id);
  };

    return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-4">1. Tahun Pelajaran & Semester</h2>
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
              className={`flex items-center justify-between p-3 rounded-lg border ${
                tp.is_active ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div>
                <span className="font-semibold text-sm text-slate-800">{tp.nama_tp}</span>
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

      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-1">2. Plotting Mapel & Kelas</h2>
        <p className="text-xs text-slate-500 mb-4">
          Guru: <strong>{guruAktif.nama_guru}</strong> • TP: <strong className="text-blue-700">{tpLokal?.nama_tp || '-'}</strong>
        </p>

        <form onSubmit={handleSimpanPlotting} className="space-y-3 mb-6 bg-slate-50 p-4 rounded-lg border border-slate-200">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Mata Pelajaran</label>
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
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                    kelasTerpilih.includes(kls)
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

        <h3 className="text-sm font-bold text-slate-700 mb-2">Daftar Mapel & Kelas Anda</h3>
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
                    <td className="py-2 font-medium text-slate-800">{item.nama_mapel}</td>
                    <td className="py-2 font-semibold text-blue-700">{item.nama_kelas}</td>
                    <td className="py-2 text-center">
                      <button
                        onClick={() => handleToggleSesiLive(item)}
                        className={`px-2.5 py-1 rounded-full font-semibold transition ${
                          item.is_sesi_aktif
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

      <div className="md:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-1">3. Keamanan & Ubah PIN ({guruAktif.nama_guru})</h2>
        <p className="text-xs text-slate-500 mb-4">
          PIN ini berlaku khusus untuk akun Anda sendiri dan tidak memengaruhi akun guru lain.
        </p>

        <form onSubmit={handleSimpanPinBaru} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Baru</label>
            <input
              type="password"
              inputMode="numeric"
              placeholder="Minimal 4 angka..."
              value={pinBaru}
              onChange={(e) => setPinBaru(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ulangi PIN Baru</label>
            <input
              type="password"
              inputMode="numeric"
              placeholder="Ketik ulang PIN baru..."
              value={konfirmasiPinBaru}
              onChange={(e) => setKonfirmasiPinBaru(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold transition"
          >
            {loading ? 'Menyimpan...' : 'Simpan PIN Baru'}
          </button>
        </form>
      </div>

      {guruAktif.is_admin && (
        <div className="md:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-blue-200">
          <h2 className="text-lg font-bold text-slate-800 mb-1">4. Kelola Akun Rekan Guru (Khusus Admin)</h2>
          <p className="text-xs text-slate-500 mb-4">
            Tambahkan akun login untuk rekan guru lain agar masing-masing dapat mengelola mata pelajaran dan PIN-nya sendiri.
          </p>

          <form onSubmit={handleTambahAkunGuru} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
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
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">Admin Utama</span>
                      ) : (
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">Guru Mapel</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {!g.is_admin && (
                        <button
                          type="button"
                          onClick={() => handleHapusAkunGuru(g)}
                          className="text-rose-600 hover:underline font-medium"
                        >
                          Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
