import { supabase } from './supabase';

export interface AntreanOffline {
  id: string;
  tabel: string;
  aksi: 'insert' | 'update' | 'upsert' | 'delete';
  payload?: any;
  kondisi?: Record<string, any>;
  opsi?: Record<string, any>;
  waktu: string;
}

const STORAGE_KEY = 'simonas_offline_queue_v1';

export function ambilAntreanOffline(): AntreanOffline[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function tambahAntreanOffline(
  item: Omit<AntreanOffline, 'id' | 'waktu'>
) {
  if (typeof window === 'undefined') return;
  try {
    const daftar = ambilAntreanOffline();
    daftar.push({
      ...item,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      waktu: new Date().toISOString(),
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(daftar));
    window.dispatchEvent(new Event('simonas-queue-updated'));
  } catch {}
}

export async function prosesAntreanOffline(): Promise<{
  berhasil: number;
  sisa: number;
}> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { berhasil: 0, sisa: ambilAntreanOffline().length };
  }

  const daftar = ambilAntreanOffline();
  if (daftar.length === 0) return { berhasil: 0, sisa: 0 };

  const gagal: AntreanOffline[] = [];
  let berhasil = 0;

  for (const item of daftar) {
    try {
      let query: any;
      if (item.aksi === 'insert') {
        query = supabase.from(item.tabel).insert(item.payload || {});
      } else if (item.aksi === 'upsert') {
        query = supabase.from(item.tabel).upsert(item.payload || {}, item.opsi);
      } else if (item.aksi === 'update') {
        query = supabase.from(item.tabel).update(item.payload || {});
        if (item.kondisi) {
          for (const [kolom, nilai] of Object.entries(item.kondisi)) {
            query = query.eq(kolom, nilai);
          }
        }
      } else if (item.aksi === 'delete') {
        query = supabase.from(item.tabel).delete();
        if (item.kondisi) {
          for (const [kolom, nilai] of Object.entries(item.kondisi)) {
            query = query.eq(kolom, nilai);
          }
        }
      }

      const { error } = await query;
      if (error) {
        console.error('Gagal sinkron item antrean:', item, error.message);
        if (
          error.message?.includes('Failed to fetch') ||
          error.message?.includes('NetworkError')
        ) {
          gagal.push(item);
        } else {
          alert(
            `Data antrean pada tabel "${item.tabel}" ditolak server: ${error.message}`
          );
        }
      } else {
        berhasil++;
      }
    } catch {
      gagal.push(item);
    }
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(gagal));
  window.dispatchEvent(new Event('simonas-queue-updated'));
  return { berhasil, sisa: gagal.length };
}
