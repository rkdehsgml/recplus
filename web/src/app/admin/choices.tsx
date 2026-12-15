"use client";

import { useRef, useState } from "react";
import s from "./choices.module.css";

type Props = {
  label: string;
  value: string;
  options: {value:string; label:string}[];
  disabled?: boolean;
  searchable?: boolean;
  change: (value:string) => void;
};

export default function Choices({label,value,options,disabled,searchable,change}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter,setFilter] = useState("");
  const matches = searchable ? options.filter(o => o.label.toLowerCase().includes(filter.trim().toLowerCase())) : options;
  const buttons = matches.map(o => <button type="button" key={o.value} aria-pressed={value === o.value}
    disabled={disabled} onClick={() => {dialog.current?.close(); change(o.value);}}>{o.label}</button>);
  if (!searchable) return <div className={s.group} role="group" aria-label={label}>{buttons}</div>;
  const current = options.find(o => o.value === value)?.label ?? "선택";
  return <div className={s.field}>
    <button type="button" disabled={disabled || !options.length} aria-haspopup="dialog" aria-label={label + " · " + current}
      onClick={() => { setFilter("");dialog.current?.showModal();dialog.current?.querySelector("input")?.focus(); }}>
      <span>{current}</span><b aria-hidden>⌄</b>
    </button>
    <dialog ref={dialog} className={s.menu} aria-label={label}>
      <header><strong>{label}</strong><button type="button" aria-label="닫기" onClick={() => dialog.current?.close()}>✕</button></header>
      <input type="search" placeholder="검색" aria-label={label + " 검색"} value={filter} onChange={e => setFilter(e.target.value)}
        onKeyDown={e => {if(e.key === "Enter") e.preventDefault();}} />
      <div className={s.options} key={filter}>{buttons}{!matches.length && <p>검색 결과가 없어요.</p>}</div>
    </dialog>
  </div>;
}
