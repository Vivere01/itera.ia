import { NextResponse } from "next/server";
import { encerrarSessao } from "@/lib/auth";

/** POST /api/auth/logout */
export async function POST() {
  await encerrarSessao();
  return NextResponse.json({ ok: true });
}
