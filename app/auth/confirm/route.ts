import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const code = request.nextUrl.searchParams.get("code");
  const flow = request.nextUrl.searchParams.get("flow");
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const result = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : tokenHash && type
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        : null;
    if (result && !result.error) {
      if (flow === "recovery" || type === "recovery") {
        return NextResponse.redirect(new URL("/auth/reset-password", request.url));
      }
      return NextResponse.redirect(new URL("/today", request.url));
    }
  }
  return NextResponse.redirect(new URL("/?auth=confirmation-error", request.url));
}
