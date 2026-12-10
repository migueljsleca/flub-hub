"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * Client side of the private-files gate. The server (src/app/api/gate) checks
 * the password and sets an httpOnly cookie; this only tracks the result and
 * holds the private links, which the browser receives after unlocking.
 */

export type PrivateLinks = { internalVideo: string; externalVideo: string; floraFile: string };
export type PrivateLinkKey = keyof PrivateLinks;

type GateState = {
  /** null while the first check is in flight */
  unlocked: boolean | null;
  links: PrivateLinks | null;
  unlock: (password: string) => Promise<boolean>;
  lock: () => Promise<void>;
};

const GateContext = createContext<GateState | null>(null);

export function useGate() {
  const ctx = useContext(GateContext);
  if (!ctx) throw new Error("useGate must be used inside <GateProvider>");
  return ctx;
}

export function GateProvider({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [links, setLinks] = useState<PrivateLinks | null>(null);

  const apply = (data: { unlocked?: boolean; links?: PrivateLinks }) => {
    setUnlocked(Boolean(data.unlocked));
    setLinks(data.links ?? null);
  };

  useEffect(() => {
    fetch("/api/gate", { cache: "no-store" })
      .then((r) => r.json())
      .then(apply)
      .catch(() => setUnlocked(false));
  }, []);

  const unlock = useCallback(async (password: string) => {
    const r = await fetch("/api/gate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!r.ok) return false;
    apply(await r.json());
    return true;
  }, []);

  const lock = useCallback(async () => {
    await fetch("/api/gate", { method: "DELETE" });
    apply({ unlocked: false });
  }, []);

  return <GateContext.Provider value={{ unlocked, links, unlock, lock }}>{children}</GateContext.Provider>;
}

/** Shows `children` once unlocked; until then, the password form. */
export function Gated({ what, children }: { what: string; children: ReactNode }) {
  const { unlocked } = useGate();
  if (unlocked === null) return <div className="h-full bg-background" />;
  if (!unlocked) return <PasswordForm what={what} />;
  return <>{children}</>;
}

function PasswordForm({ what }: { what: string }) {
  const { unlock } = useGate();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value || busy) return;
    setBusy(true);
    const ok = await unlock(value);
    setBusy(false);
    if (!ok) {
      setWrong(true);
      setValue("");
    }
  };

  // Compact: one line of text and the field. The window grows to full size once unlocked.
  return (
    <form onSubmit={submit} className="flex h-full flex-col justify-center gap-3 bg-background px-5 py-4">
      <p role="status" className={cn("flex items-center gap-2 text-sm", wrong ? "text-destructive" : "text-muted-foreground")}>
        <Lock className={cn("size-3.5 shrink-0", !wrong && "text-flux-soft")} strokeWidth={2.25} />
        {wrong ? "That password isn’t right." : `Enter the password to open ${what}.`}
      </p>
      <div className="flex w-full">
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          aria-label="Password"
          aria-invalid={wrong}
          placeholder="Password"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setWrong(false);
          }}
          className={cn(
            "h-10 min-w-0 flex-1 border bg-card px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-flux-soft",
            wrong && "border-destructive",
          )}
        />
        <button
          type="submit"
          disabled={busy || !value}
          className="flex h-10 items-center gap-1.5 bg-flux-soft px-4 font-heading text-sm font-bold text-flux-ink uppercase disabled:opacity-50"
        >
          {busy ? "…" : "Unlock"} <ArrowRight className="size-4" />
        </button>
      </div>
    </form>
  );
}
