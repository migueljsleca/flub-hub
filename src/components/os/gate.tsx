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

  return (
    <div className="flex h-full items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col items-start gap-4">
        <span className="flex size-12 items-center justify-center border bg-card text-flux-soft">
          <Lock className="size-6" strokeWidth={1.75} />
        </span>
        <h2 className="bg-flux-soft px-2 pt-1.5 pb-1 font-heading text-2xl leading-none font-bold tracking-tight text-flux-ink">
          Private
        </h2>
        <p className="text-sm text-muted-foreground">
          Enter the password to open {what}. The same password unlocks every private file in Flux Hub.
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
        <p role="status" className="min-h-5 text-sm text-destructive">
          {wrong ? "That password isn’t right." : ""}
        </p>
      </form>
    </div>
  );
}
