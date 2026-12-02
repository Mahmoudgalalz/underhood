"use client";
import { useEffect, useRef } from "react";

/** Native <dialog>: focus trap, Esc and the backdrop come for free. */
export function Modal({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto bg-transparent p-0 text-text-primary backdrop:bg-bg-base/70 backdrop:backdrop-blur-sm"
    >
      {open && children}
    </dialog>
  );
}
