export type Siswa = {
  id: number;
  nisn: string;
  nama: string;
  kelas: string;
  sekolah_id?: string | null;
};

export type Penugasan = {
  id?: string;
  nomorTugas: number;
  materi: string;
  uraian?: string;
  idPlotting?: string | null;
  fileUrl?: string;
  namaFile?: string;
  linkUrl?: string;
};

export type LogAsistensi = {
  id: number;
  siswaId: number;
  namaSiswa: string;
  kelas: string;
  tugasKe: number;
  materi: string;
  tglPengajuan: string;
  tglPeriksa: string;
  responGuru: string;
  status: string;
  nilaiHuruf: string;
  nilaiAngka: number | string;
  catatanGuru: string;
  idPlotting?: string | null;
  pemeriksaNama?: string; // <-- Tambahkan baris ini
  waktuRespon?: string;   // <-- Tambahkan baris ini
  fileTugasUrl?: string | null;
  linkTugasEksternal?: string | null;
  namaFileAsli?: string | null;

};

export const KONVERSI_NILAI: Record<string, number> = {
  "A": 90,
  "A-": 88,
  "B+": 86,
  "B": 84,
  "B-": 81,
  "C+": 79,
  "C": 77,
  "C-": 75,
};

export type Kehadiran = {
  id: number;
  siswaId: number;
  tanggal: string;
  status: "Hadir" | "Sakit" | "Izin" | "Alpa";
  idPlotting?: string | null;
};

export function hitungNilaiHurufAkhir(rataRata: number): string {
  if (rataRata >= 89) return "A";
  if (rataRata >= 87) return "A-";
  if (rataRata >= 85) return "B+";
  if (rataRata >= 82) return "B";
  if (rataRata >= 80) return "B-";
  if (rataRata >= 78) return "C+";
  if (rataRata >= 76) return "C";
  if (rataRata >= 75) return "C-";
  return "-";
}

export interface TahunPelajaran {
  id: string;
  nama_tp: string;
  is_active: boolean;
  created_at?: string;
  interval_predikat?: {
    A: { min: number; max: number };
    B: { min: number; max: number };
    C: { min: number; max: number };
    D: { min: number; max: number };
  };

}

export interface MasterSiswa {
  nisn: string;
  nama_siswa: string;
  status: 'Aktif' | 'Lulus';
}

export interface RombelSiswa {
  id: string;
  nisn: string;
  id_tp: string;
  nama_kelas: string;
  master_siswa?: MasterSiswa;
}

export interface PlottingMengajar {
  id: string;
  id_tp: string;
  id_guru?: string | null;
  nama_mapel: string;
  nama_kelas: string;
  is_sesi_aktif: boolean;
  data_guru?: {
    nama_guru: string;
  } | null;
}

export interface DataGuru {
  id: string;
  sekolah_id?: string;
  kode_guru: string;
  nama_guru: string;
  pin?: string;
  is_admin: boolean;
  is_super_admin?: boolean;
  data_sekolah?: {
    kode_sekolah: string;
    nama_sekolah: string;
  } | null;
  fileTugasUrl?: string | null;
  linkTugasEksternal?: string | null;
  namaFileAsli?: string | null;
}

export interface DataSekolah {
  id: string;
  kode_sekolah: string;
  nama_sekolah: string;
  is_active: boolean;
  created_at?: string;
}

export interface DataGuru {
  id: string;
  sekolah_id?: string;
  kode_guru: string;
  nama_guru: string;
  pin?: string;
  is_admin: boolean;
  is_super_admin?: boolean;
  data_sekolah?: {
    kode_sekolah: string;
    nama_sekolah: string;
  } | null;
  fileTugasUrl?: string | null;
  linkTugasEksternal?: string | null;
  namaFileAsli?: string | null;

}

