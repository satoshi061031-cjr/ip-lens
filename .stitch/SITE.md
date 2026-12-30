# IP Lens · 网络检测

The app uses one dashboard with three main tabs, IP details and accessible Radix dialogs.

- app/page.tsx, components/site-header.tsx and components/sliding-nav.tsx manage navigation and search. components/appearance.tsx reflects system changes and persists local display preferences.
- hooks/use-ip-lens.ts owns browser probes, local history, cancellation, and export.
- components/ip-identity.tsx and network-globe.tsx show the IP and Claude summary.
- components/device-environment.tsx and lib/device-environment.js compare local and IP clocks in memory, only on the current exit. Keep device readings out of scores, exports, storage and network requests.
- lib/reputation.js separates third-party IP signals from Claude HTTPS outcomes.
- components/ip-ownership.tsx and network-risk.tsx present details with evidence.
- components/service-diagnostics.tsx and speed-test.tsx show network measurements.
- app/api/ip/route.ts validates requests before querying IP providers.
- scripts/app-version.mjs generates and compares public/version.json from the shared application files. Keep deployment credentials and local state out of that list.

- components/language.tsx persists interface language only. Keep detected device preferences independent.
- components/exit-diagnostics.tsx requests passive records on demand for the verified current exit. Peer comparison stays in memory.
- Browser service probes cover global and mainland destinations. Opaque responses must never be described as a known landing page or HTTP status.
