import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
    try {
        const { sekolah_id, kode_guru, pin } = await request.json();

        if (!sekolah_id || !kode_guru || !pin) {
            return NextResponse.json(
                { error: "Data login tidak lengkap." },
                { status: 400 }
            );
        }

        const { data, error } = await supabaseAdmin
            .from("data_guru")
            .select("id, sekolah_id, kode_guru, nama_guru, is_admin, is_super_admin")
            .eq("sekolah_id", sekolah_id)
            .ilike("kode_guru", kode_guru.trim())
            .eq("pin", pin.trim())
            .maybeSingle();

        if (error) {
            return NextResponse.json(
                { error: `Terjadi kesalahan sistem: ${error.message}` },
                { status: 500 }
            );
        }

        if (!data) {
            return NextResponse.json(
                { error: "Kode Guru atau PIN salah untuk sekolah ini!" },
                { status: 401 }
            );
        }

        return NextResponse.json({ data });
    } catch {
        return NextResponse.json(
            { error: "Gagal memproses permintaan login." },
            { status: 500 }
        );
    }
}
