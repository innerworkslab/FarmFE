"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

type Option = { value: string; label: string };

type SearchableSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  required?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
  portalMenu?: boolean;
  "aria-label"?: string;
};

export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  searchPlaceholder = "Search by name or code",
  disabled = false,
  required = false,
  allowEmpty = false,
  emptyLabel = "None",
  className = "",
  portalMenu = false,
  "aria-label": ariaLabel,
}: SearchableSelectProps) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>();
  const selected = options.find((option) => option.value === value);
  const filteredOptions = useMemo(
    () => options.filter((option) => option.label.toLowerCase().includes(search.trim().toLowerCase())),
    [options, search]
  );
  useEffect(() => {
    if (!open || !portalMenu) return;
    const positionMenu = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const openAbove = below < 180 && above > below;
      const maxHeight = Math.max(80, Math.min(224, openAbove ? above : below));
      setMenuStyle({
        position: "fixed",
        left: rect.left,
        width: rect.width,
        top: openAbove ? Math.max(8, rect.top - maxHeight - 4) : rect.bottom + 4,
        maxHeight,
        zIndex: 100000,
      });
    };
    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open, portalMenu]);
  const menuContent = open && !disabled ? (
    <div id={listboxId} role="listbox" style={portalMenu ? menuStyle || { position: "fixed", visibility: "hidden" } : undefined} className={`${portalMenu ? "" : "absolute z-30 mt-1 w-full"} max-h-56 overflow-y-auto rounded-lg border border-green-200 bg-green-50 py-1 shadow-xl dark:border-green-900 dark:bg-green-950/20`}>
      {allowEmpty && <button type="button" role="option" aria-selected={!value} className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-green-200 dark:text-gray-200 dark:hover:bg-green-900/40" onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(""); setSearch(""); setOpen(false); }}>{emptyLabel}</button>}
      {filteredOptions.map((option) => (
        <button key={option.value} type="button" role="option" aria-selected={value === option.value} className={`block w-full px-4 py-2 text-left text-sm hover:bg-green-200 dark:hover:bg-green-900/40 ${value === option.value ? "bg-green-200 text-green-900 dark:bg-green-900/60 dark:text-green-200" : "text-gray-800 dark:text-gray-100"}`} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(option.value); setSearch(""); setOpen(false); }}>{option.label}</button>
      ))}
      {filteredOptions.length === 0 && !allowEmpty && <p className="px-4 py-2 text-sm text-gray-500">No results found.</p>}
    </div>
  ) : null;

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          disabled={disabled}
          required={required}
          placeholder={open ? searchPlaceholder : placeholder}
          value={open ? search : selected?.label || ""}
          onFocus={() => { setSearch(""); setOpen(true); }}
          onChange={(event) => { setSearch(event.target.value); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter") {
              const match = filteredOptions[0];
              if (match) { onChange(match.value); setSearch(""); setOpen(false); }
            }
          }}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          className={`h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 pr-10 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-none focus:ring-3 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-brand-800 dark:disabled:bg-gray-800 ${className}`}
        />
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-gray-500 dark:text-gray-400" />
      </div>
      {menuContent && (portalMenu && typeof document !== "undefined" ? createPortal(menuContent, document.body) : menuContent)}
    </div>
  );
}
