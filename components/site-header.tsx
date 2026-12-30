"use client";

import { LanguageMenu, useLanguage } from "./language";
import { useEffect, useRef } from "react";
import { CornerDownLeft, History, Search, Settings2 } from "lucide-react";

const sections = [
  ["overview", "网络概览"],
  ["identity", "IP 详情"],
  ["speed-test", "网络测速"],
] as const;
export type NavSection = (typeof sections)[number][0];

interface HeaderProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  onHistory: () => void;
  onSettings: () => void;
  query: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export default function SiteHeader({ active, onNavigate, onHistory, onSettings, query, onChange, onSubmit }: HeaderProps) {
  const {tr} = useLanguage();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement && event.target.closest("input,select,textarea,[contenteditable]"))) return;
      event.preventDefault();
      search.current?.focus();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <a className="brand" href="#overview" onClick={(event) => {event.preventDefault(); onNavigate("overview");}}>
          <img src="/favicon.svg" width="34" height="34" alt="" />
          IP Lens
        </a>
        <nav aria-label={tr("主导航")}>
          {sections.map(([id, name]) => (
            <button key={id} type="button" aria-current={active === id ? "page" : undefined} onClick={() => onNavigate(id)}>
              {tr(name)}
            </button>
          ))}
        </nav>
        <div className="tools">
          <form role="search" className="lookup-bar" onSubmit={(event) => {event.preventDefault(); onSubmit();}}>
            <Search size={16} aria-hidden="true"/>
            <label className="sr-only" htmlFor="lookup">{tr("查询 IP 地址")}</label>
            <input ref={search} id="lookup" type="text" placeholder={tr("查询其他 IP")} autoComplete="off" spellCheck={false} inputMode="text" enterKeyHint="search"
              value={query} maxLength={60} onChange={e=>onChange(e.target.value)}
              onKeyDown={e=> {if (e.key === "Escape") {onChange(""); e.currentTarget.blur();}}} />
            {query.trim() ? <button type="submit" title={tr("查询 IP")} aria-label={tr("查询 IP")}><CornerDownLeft size={16}/></button> : <kbd>/</kbd>}
          </form>
          <LanguageMenu />
          <button type="button" className="icon-btn" onClick={onHistory} aria-label={tr("检测记录")} title={tr("检测记录")}><History size={19}/></button>
          <button type="button" className="icon-btn" onClick={onSettings} aria-label={tr("检测设置")} title={tr("检测设置")}><Settings2 size={19}/></button>
        </div>
      </div>
    </header>
  );
}
