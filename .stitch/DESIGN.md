---
name: IP Lens — Precision Network Intelligence
colors:
  background: '#09090b'
  surface: '#111113'
  surface-container-low: '#111113'
  surface-container: '#18181b'
  surface-container-high: '#1f1f23'
  on-background: '#fafafa'
  on-surface: '#e4e4e7'
  on-surface-variant: '#a1a1aa'
  outline: '#27272a'
  outline-variant: '#1e1e21'
  primary: '#f4f4f5'
  on-primary: '#09090b'
  primary-container: '#1c1c20'
  on-primary-container: '#fafafa'
  success: '#86c9b0'
  warning: '#eab354'
  error: '#ec7a8c'
typography:
  display-lg:
    fontFamily: Geist
    fontSize: 52px
    fontWeight: '600'
    lineHeight: 60px
    letterSpacing: -0.025em
  headline-md:
    fontFamily: Geist
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: -0.015em
  body-base:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 23px
    letterSpacing: '0'
  label-sm:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 18px
    letterSpacing: 0.02em
  mono-stat:
    fontFamily: Geist Mono
    fontSize: 34px
    fontWeight: '500'
    lineHeight: 42px
    letterSpacing: -0.02em
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 10px
  lg: 14px
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 18px
  margin-mobile: 16px
  margin-desktop: 32px
---

# Design System: IP Lens · 网络洞察

## 1. Visual Theme & Atmosphere
IP Lens embodies a restrained, clinical network-diagnostic instrument inspired by Swiss precision instrumentation and modern developer tooling. Set on an obsidian Zinc-950 canvas, every surface relies on crisp 1px structural borders and tonal luminance steps rather than decorative glow or purple gradients. Density is balanced (`Level 5`), layout variance is asymmetric and intentional (`Level 7`), and motion stays fluid and physical (`Level 6`) without theatrical distraction. Every metric communicates epistemic honesty: unmeasured values stay explicitly blank (`—`), data sources are cited inline, and visual hierarchy separates primary identity, risk signals, throughput telemetry, and service reachability into scannable zones.

## 2. Color Palette & Roles

### Primary Foundation
- **Obsidian Canvas** (`#09090b`) — Root viewport background; off-black Zinc-950 depth, never pure `#000000`.
- **Carbon Surface** (`#111113`) — Primary panel and card fill; subtle step above canvas for clear containment.
- **Recessed Zinc** (`#18181b`) — Footers, recessed metric boxes, tabs track, and form inputs.
- **Elevated Graphite** (`#1f1f23`) — Interactive hover background shift for cards and secondary buttons.
- **Structural Hairline** (`#27272a`) — Primary 1px card and control borders.
- **Whisper Divider** (`#1e1e21`) — Internal row dividers and subtle separators.

### Accent & Interactive (Swiss Monochrome — Zero Chromatic Noise)
- **Alabaster Primary** (`#f4f4f5`) — Solid crisp white primary CTA fill, progress bars, and high-priority actions.
- **Obsidian Ink** (`#09090b`) — High-contrast text on Alabaster Primary buttons (18.2:1 contrast).
- **Pure Alabaster** (`#fafafa`) — Crisp white active nav markers, links, icons, and live status dots.
- **Frosted Tint** (`rgba(250, 250, 250, 0.08)`) — Soft monochrome pill backgrounds and active tab fills.

### Typography & Text Hierarchy
- **Alabaster White** (`#fafafa`) — Primary display headlines, IP addresses, primary numeric figures.
- **Silver Ink** (`#e4e4e7`) — Primary body text, card headings, form inputs.
- **Muted Zinc** (`#a1a1aa`) — Secondary descriptions, field labels, helper copy, headline secondary tone (7.4:1 contrast on `#111113`).
- **Steel Metadata** (`#8e8e96`) — Tertiary timestamps, units, source attributions (≥ 5.2:1 WCAG AA contrast).

### Functional States (Reserved Strictly for Diagnostic Data)
- **Clear / Reachable** (`#86c9b0`) — Restrained desaturated sage reserved strictly for verified reachable / low-risk diagnostic states.
- **Caution / Uncertain** (`#eab354`) — Medium risk scores, flagged VPN/proxy signals, partial results.
- **Alert / Stop / Error** (`#ec7a8c`) — High risk scores, stop-test actions, inline error banners.

## 3. Typography Rules
- **Display & UI Sans:** `Geist`, paired with `"PingFang SC"`, `"Hiragino Sans GB"`, `"Microsoft YaHei"`, system sans-serif fallback. Tight display tracking (`-0.025em`), hierarchy driven by weight (`500`–`600`) and tonal contrast.
- **Monospace Telemetry:** `Geist Mono` / `JetBrains Mono` / `ui-monospace` with `font-variant-numeric: tabular-nums` for IPv4/IPv6 addresses, ASN codes, CIDR blocks, coordinates, latencies, and Mbps speeds.
- **Minimum Floor (Hard Gate):** Body copy `14px–15px` (`line-height: 1.65`, `font-weight: 400`); metadata, pills, and labels strictly `≥ 12px` (`0.75rem`). Thin `font-weight: 300` small text is banned.
- **Banned Fonts:** `Inter` and generic serif stacks (`Georgia`, `Times New Roman`, `Garamond`).

## 4. Component Stylings
- **Buttons:** Flat architectural surfaces, `10px` radius, zero outer neon glow. Primary uses Alabaster Primary fill (`#f4f4f5`) with Obsidian Ink (`#09090b`) text and tactile `active:scale-[0.98]` push feedback. Secondary uses translucent outline (`#27272a`) with hover elevation (`#1f1f23`). Minimum height `44px` on touch/mobile viewports.
- **Cards & Panels:** Consistent `14px` corner radius (`10px` for compact nested items), Carbon Surface fill (`#111113`), crisp 1px Structural Hairline border (`#27272a`), generous internal padding (`20px–24px`).
- **Navigation:** Sticky translucent header (`rgba(9, 9, 11, 0.85)` + `backdrop-filter: blur(12px)`), single-row horizontal navigation on desktop, horizontally scrollable `44px`-tall pill bar on mobile.
- **Inputs & Forms:** Label above field (`13px–14px`), Recessed Zinc fill (`#18181b`), `10px` radius, crisp monochrome focus ring (`2px solid #e4e4e7`, `2px` offset), helper copy below (`12px–13px`).
- **Loaders:** Dimension-matched Skeleton shimmer blocks (`components/ui/skeleton.tsx`) for IP identity, risk telemetry, ownership fields, and active service probes — no circular spinning icons.
- **Modals / Dialogs:** Built on native HTML `<dialog>` (`showModal()`) with built-in focus trapping, Escape dismissal, blurred backdrop, and background scroll lock. Dense documentation inside Help modal is organized with interactive Tabs.

## 5. Layout Principles
- **Grid-First & Containment:** CSS Grid for all structural regions, centered within `max-width: 1200px`, edge padding `32px` desktop / `20px` tablet / `16px` mobile. Root shell uses `min-height: 100dvh`.
- **Asymmetric Hero:** Left-aligned editorial typography with right-aligned singular primary CTA; no centered hero blocks, no decorative scroll prompts.
- **Information Proximity:** Service connectivity KPI summary cards sit directly inside the Mainstream Service Connectivity section rather than detached above Speed Test; redundant VPN/Proxy KPI cards are eliminated.
- **Strict Responsive Collapse:** Zero horizontal overflow across `375px`, `390px`, `768px`, `1024px`, and `1440px`. Below `768px`, multi-column identity, IP details, ownership grids, and service card grids collapse cleanly so no CIDR/timezone strings break mid-word; primary CTA expands full-width on mobile (`< 640px`), and all interactive touch targets meet `≥ 44px`.

## 6. Motion & Interaction
- **Transitions:** Smooth physical cubic-bezier (`cubic-bezier(0.22, 1, 0.36, 1)`) animating `transform` and `opacity` only.
- **Perpetual Micro-States:** Subtle pulsing live indicator dot during active measurements; shimmer skeletons during loading states.
- **Reduced Motion:** Full `@media (prefers-reduced-motion: reduce)` compliance disabling non-essential motion.

## 7. Anti-Patterns (Banned)
- No AI purple/lavender neon aesthetics (`#b7a0f7`, purple-tinted neutral text/borders).
- No pure black (`#000000`).
- No `Inter` or `Georgia` serif fonts.
- No sub-`12px` text anywhere on desktop or mobile.
- No circular loading spinners (`LoaderCircle.spin`).
- No fabricated metrics or placeholder round numbers.
- No emojis in UI chrome.
- No `100vh` (always `100dvh`).
