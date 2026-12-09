import { NextResponse, type NextRequest } from "next/server";
import { GATE_COOKIE, isUnlocked } from "@/lib/gate";

/**
 * The presentation's images and videos live in public/deck. Serve them only to
 * browsers that have unlocked the private files (see src/lib/gate.ts).
 */
export function proxy(request: NextRequest) {
  if (isUnlocked(request.cookies.get(GATE_COOKIE)?.value)) return NextResponse.next();
  return new NextResponse("Locked", { status: 401, headers: { "cache-control": "no-store" } });
}

export const config = {
  matcher: "/deck/:path*",
};
