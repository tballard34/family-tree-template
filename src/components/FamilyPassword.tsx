import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";

import { familyConfig } from "@/family-config";
import { letIn } from "@/lib/family";
import { setFamily, unlocked } from "@/lib/tree";
import { redraw, useTree } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Icon, IconButton, pillBase } from "@/ui";

/** Whether the relatives behind the family's password are showing. */
export const useUnlocked = () => useTree(() => unlocked);
/** Asks for the password in a pop-up, once on each device. It goes away by itself, because whoever shows it stops once it is right. */
export function PasswordBox({
  why,
  onClose,
  onGone,
}: {
  why: string;
  onClose: () => void;
  /** Once it is off the screen, however it closed. */
  onGone?: () => void;
}) {
  const [password, setPassword] = useState(""),
    [state, setState] = useState<"busy" | "wrong" | "failed">(),
    box = useRef<HTMLInputElement>(null);
  const unlock = async () => {
    if (!password.trim() || state === "busy") return;
    setState("busy");
    try {
      const list = await letIn(password);
      setState(list ? undefined : "wrong");
      if (!list) return;
      setFamily(list);
      redraw();
    } catch {
      setState("failed");
    }
  };
  return (
    <Dialog.Root open onOpenChange={(on) => !on && onClose()}>
      <Dialog.Portal>
        <div className="fixed inset-0 z-20 touch-none bg-black/25 dark:bg-black/50" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            box.current?.focus();
          }}
          onCloseAutoFocus={onGone}
          className="fixed top-[22dvh] left-1/2 z-20 w-[min(400px,calc(100vw-32px))] -translate-x-1/2 rounded-[22px] bg-surface p-6 pt-5 shadow-panel phone:top-3 short:top-2"
        >
          <div className="-mr-2.5 flex items-center justify-between">
            <Dialog.Title className="font-serif text-[23px]">Family password</Dialog.Title>
            <IconButton n="x" label="Close" onClick={onClose} />
          </div>
          <Dialog.Description className="mt-1 text-balance text-foreground-secondary">
            {why}
          </Dialog.Description>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void unlock();
            }}
          >
            {/* The edge shows where you are typing, instead of an outline inside the box. */}
            <div className="my-4 flex h-12 items-center rounded-full border bg-transparent p-1 focus-within:border-foreground-secondary">
              <input
                className="h-full min-w-0 flex-1 rounded-full bg-transparent px-3.5 text-base outline-0 placeholder:text-foreground-secondary"
                placeholder="Password"
                aria-label="Family password"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="go"
                readOnly={state === "busy"}
                ref={box}
                value={password}
                onChange={(e) => {
                  if (state === "busy") return;
                  setPassword(e.target.value);
                  setState(undefined);
                }}
              />
              <button
                disabled={state === "busy"}
                className="h-full rounded-full bg-primary px-5 text-center text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {state === "busy" ? "Checking…" : "Enter"}
              </button>
            </div>
            <p aria-live="polite">
              <span className="block">
                {state === "wrong"
                  ? "That isn’t it."
                  : state === "failed"
                    ? "That didn’t load. Try again."
                    : "You only type it once on this device."}
              </span>
              Don’t have it? Ask {familyConfig.contactName}.
              {familyConfig.demoPasswordHint && (
                <span className="mt-1 block text-xs text-foreground-secondary">
                  {familyConfig.demoPasswordHint}
                </span>
              )}
            </p>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function UnlockFamily() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        className={cn(pillBase, "pointer-events-auto h-10 gap-2 px-4 hover:bg-raised")}
        onClick={() => setAsking(true)}
      >
        <Icon n="lock" size="size-4" className="text-foreground-secondary" />
        Unlock more relatives
      </button>
      {asking && (
        <PasswordBox
          why="Some relatives’ names are only for the family to see."
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
