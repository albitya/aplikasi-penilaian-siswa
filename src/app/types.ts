export type Siswa = {
  id: number;
  nisn: string;
  nama: string;
  kelas: string;
};

export type Penugasan = {
  nomorTugas: number;
  materi: string;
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
  responGuru: "Menunggu Respon" | "Sudah Direspon";
  status: "-" | "Belum Tuntas" | "Tuntas";
  nilaiHuruf: string;
  nilaiAngka: number | string;
  catatanGuru: string;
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
