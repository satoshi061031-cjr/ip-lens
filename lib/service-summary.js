import { SERVICES } from "./network.js";

// Keep completed responses independent from progress, including when a run is cancelled.
export function serviceSummary(results, mainland) {
  const region = SERVICES.filter(service => (service.category === "mainland") === mainland);
  const measured = region.map(service => results[service.id]).filter(Boolean);
  return {
    total: region.length,
    measured: measured.length,
    reached: measured.filter(result => result.status === "reachable").length,
  };
}
