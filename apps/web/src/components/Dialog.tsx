// The app's own "Are you sure?" and message windows, used instead of the
// browser's window.confirm / window.alert (which look different in every
// browser and can't be styled).
//
// Any component can ask a question and wait for the answer:
//
//   const dialog = useDialog();
//   if (!(await dialog.confirm({ message: "Delete?", confirmLabel: "Delete" }))) return;
//   await dialog.alert("Something went wrong.");
//
// It is built on the HTML <dialog> element: showModal() puts it above
// everything, keeps keyboard focus inside and closes on Escape for free.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

type ConfirmOptions = {
  message: string;
  confirmLabel: string;
  // Text of the "no" button; "Go back" when not given.
  cancelLabel?: string;
  // Red button for actions that delete or cancel something (the default).
  danger?: boolean;
};

type Request = (ConfirmOptions & { kind: "confirm" }) | { kind: "alert"; message: string };

type DialogApi = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (message: string) => Promise<void>;
};

const DialogContext = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [request, setRequest] = useState<Request | null>(null);
  // Called with the answer when the window closes.
  const resolveRef = useRef<((answer: boolean) => void) | null>(null);

  const open = useCallback((req: Request) => {
    resolveRef.current?.(false); // a window was still open: treat it as "no"
    setRequest(req);
    return new Promise<boolean>((resolve) => (resolveRef.current = resolve));
  }, []);

  const api: DialogApi = {
    confirm: (options) => open({ ...options, kind: "confirm" }),
    alert: (message) => open({ kind: "alert", message }).then(() => {}),
  };

  // Show the window once there is a question to ask.
  useEffect(() => {
    if (request && !ref.current?.open) ref.current?.showModal();
  }, [request]);

  function close(answer: boolean) {
    ref.current?.close();
    setRequest(null);
    resolveRef.current?.(answer);
    resolveRef.current = null;
  }

  const danger = request?.kind === "confirm" && request.danger !== false;

  return (
    <DialogContext.Provider value={api}>
      {children}
      <dialog
        ref={ref}
        // Escape key → same as "Back".
        onCancel={(e) => {
          e.preventDefault();
          close(false);
        }}
        // A click on the dark background (outside the box) → "Back".
        onClick={(e) => {
          if (e.target === ref.current) close(false);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-surface p-0 text-slate-100 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm open:animate-[dialog-in_150ms_ease-out]"
      >
        {request && (
          <div className="space-y-5 p-6">
            <div className="flex gap-4">
              <div
                aria-hidden="true"
                className={`flex size-10 shrink-0 items-center justify-center rounded-full ${danger ? "bg-red-950 text-red-400" : "bg-sky-950 text-accent"}`}
              >
                {danger ? (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-5">
                    <path
                      fillRule="evenodd"
                      d="M8.49 2.87a1.75 1.75 0 0 1 3.02 0l6.28 10.88A1.75 1.75 0 0 1 16.28 16.4H3.72a1.75 1.75 0 0 1-1.51-2.63L8.49 2.87ZM10 6.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6.5Zm0 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                      clipRule="evenodd"
                    />
                  </svg>
                ) : (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-5">
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.25v3.25a.75.75 0 0 0 1.5 0V9.75A.75.75 0 0 0 10 9H9Z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </div>
              <p className="self-center leading-relaxed">{request.message}</p>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {request.kind === "confirm" ? (
                <>
                  {/* autoFocus on "Back": pressing Enter by accident never deletes anything. */}
                  <button autoFocus className="btn-ghost py-2.5 text-base sm:text-sm" onClick={() => close(false)}>
                    {request.cancelLabel ?? t("dialog.back")}
                  </button>
                  <button className={`btn ${danger ? "bg-red-500 text-white" : ""}`} onClick={() => close(true)}>
                    {request.confirmLabel}
                  </button>
                </>
              ) : (
                <button autoFocus className="btn" onClick={() => close(true)}>
                  {t("dialog.ok")}
                </button>
              )}
            </div>
          </div>
        )}
      </dialog>
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialog must be used inside <DialogProvider>");
  return ctx;
}
