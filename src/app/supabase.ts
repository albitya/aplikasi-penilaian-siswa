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
  let builder: any = rawSupabase.from(tabel);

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

  const proxy: any = new Proxy(
    {},
    {
      get(_, prop: string) {
        if (prop === "insert") {
          return (payload: any, opsi?: any) => {
            aksiMutasi = "insert";
            payloadMutasi = payload;
            opsiMutasi = opsi;
            builder = builder.insert(payload, opsi);
            return proxy;
          };
        }
        if (prop === "update") {
          return (payload: any, opsi?: any) => {
            aksiMutasi = "update";
            payloadMutasi = payload;
            opsiMutasi = opsi;
            builder = builder.update(payload, opsi);
            return proxy;
          };
        }
        if (prop === "upsert") {
          return (payload: any, opsi?: any) => {
            aksiMutasi = "upsert";
            payloadMutasi = payload;
            opsiMutasi = opsi;
            builder = builder.upsert(payload, opsi);
            return proxy;
          };
        }
        if (prop === "delete") {
          return (opsi?: any) => {
            aksiMutasi = "delete";
            opsiMutasi = opsi;
            builder = builder.delete(opsi);
            return proxy;
          };
        }
        if (prop === "eq") {
          return (kolom: string, nilai: any) => {
            kondisiEq[kolom] = nilai;
            builder = builder.eq(kolom, nilai);
            return proxy;
          };
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => {
            pakaiSingle = true;
            builder = builder[prop]();
            return proxy;
          };
        }
        if (prop === "then") {
          return (onFulfilled: any, onRejected: any) => {
            const isOffline =
              typeof window !== "undefined" && !navigator.onLine;

            if (aksiMutasi && isOffline) {
              simpanKeAntreanLokal({
                tabel,
                aksi: aksiMutasi,
                payload: payloadMutasi,
                kondisi:
                  Object.keys(kondisiEq).length > 0 ? kondisiEq : undefined,
                opsi: opsiMutasi,
              });
              return Promise.resolve(buatHasilSuksesOffline()).then(
                onFulfilled,
                onRejected
              );
            }

            return builder.then(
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

        const val = builder[prop];
        if (typeof val === "function") {
          return (...args: any[]) => {
            builder = val.apply(builder, args);
            return proxy;
          };
        }
        return val;
      },
    }
  );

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
