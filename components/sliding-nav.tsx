"use client";

import { Activity, Gauge, Globe2 } from "lucide-react";
import { useRef, useState, type PointerEvent as Pointer } from "react";
import { useLanguage } from "./language";
import type { NavSection } from "./site-header";

const tabs = [
  ["overview", "概览", "Overview", Globe2],
  ["services", "连通性", "Services", Activity],
  ["speed-test", "测速", "Speed", Gauge],
] as const;

type Props = { active: NavSection; navigate: (section: NavSection) => void };

export function SlidingNav({ active, navigate }: Props) {
  const { en } = useLanguage();
  const current = Math.max(0, tabs.findIndex(item => item[0] === active));
  const [drag, setDrag] = useState<number | null>(null);
  const first = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const ignoreClick = useRef(false);
  const root = useRef<HTMLElement>(null);

  function index(e: Pointer<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const inset = 6; // one pixel border plus five pixels of padding
    const width = Math.max(1, (rect.width - 2 * inset) / tabs.length);
    return Math.max(0, Math.min(tabs.length - 1, (e.clientX - rect.left - inset) / width - 0.5));
  }

  function end(e: Pointer<HTMLElement>, commit: boolean) {
    const start = first.current;
    if (!start || e.pointerId !== start.id) return;
    first.current = null;
    setDrag(null);
    if (!start.moved) return;
    ignoreClick.current = true;
    const box = e.currentTarget.getBoundingClientRect();
    if (commit && e.clientY >= box.top - 32 && e.clientY <= box.bottom + 32) {
      navigate(tabs[Math.round(index(e))][0]);
    }
  }

  return (
    <nav className="bottom-slider" ref={root} aria-label={en ? "Page navigation" : "底部导航"}
      data-drag={drag !== null}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        ignoreClick.current = false;
        first.current = { id: e.pointerId, x: e.clientX, moved: false };
      }}
      onPointerMove={e => {
        const start = first.current;
        if (!start || e.pointerId !== start.id) return;
        if (!start.moved && Math.abs(e.clientX - start.x) < 4) return;
        if (!start.moved) {
          start.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setDrag(index(e));
      }}
      onPointerUp={e => end(e, true)}
      onPointerCancel={e => end(e, false)}
      onLostPointerCapture={e => { if (e.target === e.currentTarget) end(e, false); }}
      onPointerLeave={e => { if (!first.current?.moved) end(e, false); }}
      onKeyDown={e => {
        const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!delta) return;
        e.preventDefault();
        const i = (tabs.length + current + delta) % tabs.length;
        navigate(tabs[i][0]);
        root.current?.querySelectorAll("button")[i]?.focus({ preventScroll: true });
      }}>
      <span aria-hidden="true" style={{ transform: "translate3d(" + ((drag ?? current) * 100) + "%,0,0)" }} />
      {tabs.map(([id, cn, us, Icon], i) => (
        <button key={id} type="button" aria-current={i === current ? "page" : undefined}
          data-hot={i === Math.round(drag ?? current)}
          onClick={e => {
            if (!e.detail || !ignoreClick.current) navigate(id);
            ignoreClick.current = false;
          }}>
          <Icon size={21} strokeWidth={1.85} aria-hidden="true" />{en ? us : cn}
        </button>
      ))}
    </nav>
  );
}
