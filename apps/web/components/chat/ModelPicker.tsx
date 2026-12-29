"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { MODEL_FAMILIES } from "@parallax/shared";
import { familyColor, useModels } from "@/lib/models";

export function ModelPicker({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  const { models } = useModels();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = models.find((m) => m.id === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md px-2 py-1 text-[14px] text-[#e0e0e0] transition-colors hover:bg-[#31312f] disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: familyColor(current?.family ?? "") }} />
        <span className="truncate">{current?.display_name ?? value}</span>
        {!disabled && <ChevronDown className={`h-3.5 w-3.5 text-[#a1a19d] transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {open && (
        <div role="listbox" className="custom-scrollbar absolute left-0 top-full z-30 mt-1 max-h-[60vh] w-[300px] overflow-y-auto rounded-lg border border-[#4a4a47] bg-[#3a3a38] py-1 shadow-2xl">
          {MODEL_FAMILIES.map((fam) => {
            const items = models.filter((m) => m.family === fam.id);
            if (!items.length) return null;
            return (
              <div key={fam.id} className="py-1">
                <div className="px-3 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-[#a1a19d]">{fam.label}</div>
                {items.map((m) => (
                  <button
                    key={m.id}
                    role="option"
                    aria-selected={m.id === value}
                    onClick={() => {
                      onChange(m.id);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13.5px] text-[#f0f0f5] hover:bg-[#2f2f2d]"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: fam.color }} />
                    <span className="flex-1 truncate">{m.display_name}</span>
                    {!m.available && <span className="text-[10px] uppercase tracking-wide text-[#a1a19d]" title="No provider key configured: responses are simulated">mock</span>}
                    {m.id === value && <Check className="h-3.5 w-3.5 text-accent" />}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
