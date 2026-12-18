import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { aktor_id, aksi, payload } = body;

        if (!aktor_id || !aksi) {
            return NextResponse.json(
                { error: "Identitas pengirim atau jenis aksi tidak valid." },
                { status: 400 }
            );
        }

        // 1. Verifikasi identitas & hak akses aktor langsung di server
        const { data: aktor, error: errAktor } = await supabaseAdmin
            .from("data_guru")
            .select("id, sekolah_id, is_admin, is_super_admin")
            .eq("id", aktor_id)
            .maybeSingle();

        if (errAktor || !aktor) {
            return NextResponse.json(
                { error: "Akun pengirim tidak ditemukan atau tidak sah." },
                { status: 403 }
            );
        }

        // 2. Jalankan aksi sesuai peran
        switch (aksi) {
            case "tambah_guru": {
                if (!aktor.is_admin && !aktor.is_super_admin) {
                    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
                }
                const { error } = await supabaseAdmin.from("data_guru").insert([
                    {
                        sekolah_id: aktor.sekolah_id || null,
                        kode_guru: payload.kode_guru,
                        nama_guru: payload.nama_guru,
                        pin: payload.pin,
                        is_admin: Boolean(payload.is_admin),
                    },
                ]);
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "toggle_admin_guru": {
                if (!aktor.is_admin && !aktor.is_super_admin) {
                    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
                }
                if (payload.target_id === aktor.id) {
                    return NextResponse.json({ error: "Tidak dapat mengubah akun sendiri." }, { status: 400 });
                }
                let q = supabaseAdmin
                    .from("data_guru")
                    .update({ is_admin: Boolean(payload.is_admin) })
                    .eq("id", payload.target_id);
                if (!aktor.is_super_admin && aktor.sekolah_id) {
                    q = q.eq("sekolah_id", aktor.sekolah_id);
                }
                const { error } = await q;
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "hapus_guru": {
                if (!aktor.is_admin && !aktor.is_super_admin) {
                    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
                }
                if (payload.target_id === aktor.id) {
                    return NextResponse.json({ error: "Tidak dapat menghapus akun sendiri." }, { status: 400 });
                }
                let q = supabaseAdmin.from("data_guru").delete().eq("id", payload.target_id);
                if (!aktor.is_super_admin && aktor.sekolah_id) {
                    q = q.eq("sekolah_id", aktor.sekolah_id);
                }
                const { error } = await q;
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "reset_pin_guru": {
                const mode = payload.mode || "admin";
                if (mode === "super_admin") {
                    if (!aktor.is_super_admin) {
                        return NextResponse.json({ error: "Hanya Super Admin." }, { status: 403 });
                    }
                } else {
                    if (!aktor.is_admin) {
                        return NextResponse.json({ error: "Hanya Admin." }, { status: 403 });
                    }
                    if (payload.target_id === aktor.id) {
                        return NextResponse.json({ error: "Tidak dapat mereset PIN sendiri." }, { status: 400 });
                    }
                }

                let q = supabaseAdmin
                    .from("data_guru")
                    .update({ pin: "123456" })
                    .eq("id", payload.target_id);
                if (mode === "admin" && aktor.sekolah_id) {
                    q = q.eq("sekolah_id", aktor.sekolah_id);
                }
                const { error } = await q;
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "ubah_pin_sendiri": {
                const { error } = await supabaseAdmin
                    .from("data_guru")
                    .update({ pin: payload.pin_baru })
                    .eq("id", aktor.id);
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "tambah_sekolah": {
                if (!aktor.is_super_admin) {
                    return NextResponse.json({ error: "Hanya Super Admin." }, { status: 403 });
                }
                const { data: sekData, error: errSek } = await supabaseAdmin
                    .from("data_sekolah")
                    .insert([
                        {
                            kode_sekolah: payload.kode_sekolah,
                            nama_sekolah: payload.nama_sekolah,
                            is_active: true,
                        },
                    ])
                    .select()
                    .single();

                if (errSek || !sekData) {
                    return NextResponse.json(
                        { error: errSek?.message || "Gagal membuat sekolah." },
                        { status: 400 }
                    );
                }

                const { error: errAdm } = await supabaseAdmin.from("data_guru").insert([
                    {
                        sekolah_id: sekData.id,
                        kode_guru: payload.kode_admin,
                        nama_guru: payload.nama_admin,
                        pin: payload.pin_admin,
                        is_admin: true,
                        is_super_admin: false,
                    },
                ]);

                if (errAdm) {
                    return NextResponse.json(
                        { error: `Sekolah terbuat, namun gagal membuat Admin: ${errAdm.message}` },
                        { status: 400 }
                    );
                }
                return NextResponse.json({ ok: true });
            }

            case "toggle_status_sekolah": {
                if (!aktor.is_super_admin) {
                    return NextResponse.json({ error: "Hanya Super Admin." }, { status: 403 });
                }
                if (payload.sekolah_id === aktor.sekolah_id) {
                    return NextResponse.json({ error: "Tidak dapat menonaktifkan sekolah utama." }, { status: 400 });
                }
                const { error } = await supabaseAdmin
                    .from("data_sekolah")
                    .update({ is_active: Boolean(payload.is_active) })
                    .eq("id", payload.sekolah_id);
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            case "hapus_sekolah": {
                if (!aktor.is_super_admin) {
                    return NextResponse.json({ error: "Hanya Super Admin." }, { status: 403 });
                }
                if (payload.sekolah_id === aktor.sekolah_id) {
                    return NextResponse.json({ error: "Tidak dapat menghapus sekolah utama." }, { status: 400 });
                }

                await supabaseAdmin.from("data_guru").delete().eq("sekolah_id", payload.sekolah_id);
                await supabaseAdmin.from("siswa").delete().eq("sekolah_id", payload.sekolah_id);
                await supabaseAdmin.from("master_siswa").delete().eq("sekolah_id", payload.sekolah_id);

                const { error } = await supabaseAdmin
                    .from("data_sekolah")
                    .delete()
                    .eq("id", payload.sekolah_id);

                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                return NextResponse.json({ ok: true });
            }

            default:
                return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
        }
    } catch {
        return NextResponse.json(
            { error: "Terjadi kesalahan pada server saat memproses aksi." },
            { status: 500 }
        );
    }
}
