import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const rawSupabase = createClient(supabaseUrl, supabaseAnonKey);

const STORAGE_KEY = "simonas_offline_queue_v1";

function simpanKeAntreanLokal(item: {
  tabel: string;
  aksi: "insert" | "update" | "upsert" | "delete";
  payload?: any;
  kondisi?: Record<string, any>;
  opsi?: Record<string, any>;
}) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const daftar = raw ? JSON.parse(raw) : [];
    daftar.push({
      ...item,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      waktu: new Date().toISOString(),
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(daftar));
    window.dispatchEvent(new Event("simonas-queue-updated"));
  } catch {}
}

function buatQueryOfflineAware(tabel: string) {
  const realQuery: any = rawSupabase.from(tabel);

  let aksiMutasi: "insert" | "update" | "upsert" | "delete" | null = null;
  let payloadMutasi: any = undefined;
  let opsiMutasi: Record<string, any> | undefined = undefined;
  const kondisiEq: Record<string, any> = {};
  let pakaiSingle = false;

  const buatHasilSuksesOffline = () => {
    const contohBaris = Array.isArray(payloadMutasi)
      ? payloadMutasi[0]
      : payloadMutasi;
    const dataFake = contohBaris
      ? { id: Date.now(), ...contohBaris }
      : { id: Date.now() };
    return {
      data: pakaiSingle
        ? dataFake
        : Array.isArray(payloadMutasi)
        ? payloadMutasi.map((p, idx) => ({ id: Date.now() + idx, ...p }))
        : [dataFake],
      error: null,
    };
  };

  const proxy: any = new Proxy(realQuery, {
    get(target, prop: string) {
      if (prop === "insert") {
        return (payload: any, opsi?: any) => {
          aksiMutasi = "insert";
          payloadMutasi = payload;
          opsiMutasi = opsi;
          target.insert(payload, opsi);
          return proxy;
        };
      }
      if (prop === "update") {
        return (payload: any, opsi?: any) => {
          aksiMutasi = "update";
          payloadMutasi = payload;
          opsiMutasi = opsi;
          target.update(payload, opsi);
          return proxy;
        };
      }
      if (prop === "upsert") {
        return (payload: any, opsi?: any) => {
          aksiMutasi = "upsert";
          payloadMutasi = payload;
          opsiMutasi = opsi;
          target.upsert(payload, opsi);
          return proxy;
        };
      }
      if (prop === "delete") {
        return (opsi?: any) => {
          aksiMutasi = "delete";
          opsiMutasi = opsi;
          target.delete(opsi);
          return proxy;
        };
      }
      if (prop === "eq") {
        return (kolom: string, nilai: any) => {
          kondisiEq[kolom] = nilai;
          target.eq(kolom, nilai);
          return proxy;
        };
      }
      if (prop === "single" || prop === "maybeSingle") {
        return () => {
          pakaiSingle = true;
          target[prop]();
          return proxy;
        };
      }
      if (prop === "then") {
        return (onFulfilled: any, onRejected: any) => {
          const isOffline =
            typeof window !== "undefined" && !navigator.onLine;

          // Jika mutasi dijalankan saat offline, langsung simpan ke antrean tanpa error
          if (aksiMutasi && isOffline) {
            simpanKeAntreanLokal({
              tabel,
              aksi: aksiMutasi,
              payload: payloadMutasi,
              kondisi: Object.keys(kondisiEq).length > 0 ? kondisiEq : undefined,
              opsi: opsiMutasi,
            });
            return Promise.resolve(buatHasilSuksesOffline()).then(
              onFulfilled,
              onRejected
            );
          }

          // Jika online, coba kirim ke Supabase; jika gagal jaringan, otomatis masuk antrean
          return target.then(
            (res: any) => {
              if (
                aksiMutasi &&
                res?.error &&
                (res.error.message?.includes("Failed to fetch") ||
                  res.error.message?.includes("NetworkError") ||
                  (typeof window !== "undefined" && !navigator.onLine))
              ) {
                simpanKeAntreanLokal({
                  tabel,
                  aksi: aksiMutasi,
                  payload: payloadMutasi,
                  kondisi:
                    Object.keys(kondisiEq).length > 0 ? kondisiEq : undefined,
                  opsi: opsiMutasi,
                });
                return onFulfilled
                  ? onFulfilled(buatHasilSuksesOffline())
                  : buatHasilSuksesOffline();
              }
              return onFulfilled ? onFulfilled(res) : res;
            },
            (err: any) => {
              if (aksiMutasi) {
                simpanKeAntreanLokal({
                  tabel,
                  aksi: aksiMutasi,
                  payload: payloadMutasi,
                  kondisi:
                    Object.keys(kondisiEq).length > 0 ? kondisiEq : undefined,
                  opsi: opsiMutasi,
                });
                return onFulfilled
                  ? onFulfilled(buatHasilSuksesOffline())
                  : buatHasilSuksesOffline();
              }
              return onRejected ? onRejected(err) : Promise.reject(err);
            }
          );
        };
      }

      const val = target[prop];
      if (typeof val === "function") {
        return (...args: any[]) => {
          const res = val.apply(target, args);
          return res === target ? proxy : res;
        };
      }
      return val;
    },
  });

  return proxy;
}

export const supabase = new Proxy(rawSupabase, {
  get(target, prop: string) {
    if (prop === "from") {
      return (tabel: string) => buatQueryOfflineAware(tabel);
    }
    return (target as any)[prop];
  },
});
