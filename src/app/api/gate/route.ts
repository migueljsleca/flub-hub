import { cookies } from "next/headers";
import { GATE_COOKIE, GATE_MAX_AGE, PRIVATE_LINKS, checkPassword, isUnlocked, unlockToken } from "@/lib/gate";

/** Is this browser unlocked? If so, it also gets the private links. */
export async function GET() {
  const unlocked = isUnlocked((await cookies()).get(GATE_COOKIE)?.value);
  return Response.json(unlocked ? { unlocked, links: PRIVATE_LINKS } : { unlocked });
}

/** Unlock with the password: sets the gate cookie and returns the private links. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!checkPassword(body?.password)) {
    // A short pause makes guessing slower without bothering a real person.
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ unlocked: false }, { status: 401 });
  }
  (await cookies()).set(GATE_COOKIE, unlockToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GATE_MAX_AGE,
  });
  return Response.json({ unlocked: true, links: PRIVATE_LINKS });
}

/** Lock this browser again. */
export async function DELETE() {
  (await cookies()).delete(GATE_COOKIE);
  return Response.json({ unlocked: false });
}
