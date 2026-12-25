# Site Constitution: IP Lens · 网络洞察

## 1. Core Identity
- **Project Name:** IP Lens · 网络洞察
- **Mission:** Provide transparent, browser-grounded public IP intelligence, risk attribution, Cloudflare speed telemetry, and mainstream service HTTPS reachability checks with zero fabricated metrics.
- **Target Audience:** Developers, network engineers, cross-border users, and privacy-conscious visitors inspecting egress IP quality and real-world connectivity.
- **Voice:** Clinical, honest, concise, verifiable Chinese technical prose.

## 2. Visual Language
- **Vibe:** Precision · Restrained · Transparent
- **Design System Source of Truth:** `.stitch/DESIGN.md`

## 3. Architecture & File Structure
- `app/layout.tsx` — Root shell, Geist / Geist Mono typography, dark theme metadata
- `app/globals.css` — Design tokens (`:root` + `@theme inline`) and structural layout styles
- `app/page.tsx` — Clean composition page wiring hooks and modular section components
- `hooks/use-ip-lens.ts` — IP lookup, browser diagnostics, local history store, export & toast logic
- `components/site-header.tsx` — Sticky navigation bar and global tools
- `components/ip-identity.tsx` — Public IP card, dot-matrix map, and Network Identity classification card
- `components/network-risk.tsx` — ProxyCheck risk score and VPN/Proxy/Datacenter/Tor flags
- `components/ip-ownership.tsx` — ISP/ASN network ownership and approximate geolocation cards
- `components/speed-test.tsx` — Cloudflare HTTPS download/upload/latency/jitter test with local history
- `components/service-diagnostics.tsx` — Service KPI summary, category filters, search, grid/list cards
- `components/lens-modals.tsx` — Accessible native `<dialog>` modals (Settings, Tabbed Help, History, Service Detail)

## 4. Live Sitemap
- [x] `/` — Single-page Network Intelligence Workbench (Overview, IP Ownership, Speed Test, Service Diagnostics, Local History Modal)
- [x] `/api/ip` — Same-origin IP intelligence & ProxyCheck aggregation endpoint

## 5. Roadmap Backlog
- **High Priority:** Enforce `taste-design` visual tokens, ≥ 12px/14px typography floor, ≥ 44px mobile touch targets, Skeleton loaders, Radix Dialog accessibility, ESLint zero-error compliance.
- **Medium Priority:** Modular component decomposition, quick sample IP lookup chips, tabbed Help modal, information proximity cleanup.
- **Low Priority:** Optional multi-region speed endpoint selection and export format presets.
