import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Counts, OwnerStats } from "../lib/savedTypes";
import "../styles/finance.css";

export const STATS_DAYS = 30;

export function useOwnerStats() {
  return useQuery({ queryKey: ["owner", "stats", STATS_DAYS], queryFn: () => api.get<OwnerStats>("/owner/stats", { days: STATS_DAYS }), staleTime: 60_000 });
}

const n = (value: number) => value.toLocaleString("en-PH");

// Three plain counts. "Shown" is how often the home appeared in a search, "Opened" how often its page was opened,
// "Asked" how many people asked to rent it.
export function NumberTrio({ counts, label }: { counts: Counts | undefined; label?: string }) {
  const c = counts ?? { impressions: 0, views: 0, enquiries: 0 };
  return (
    <span className="trio" title="Shown in a search, page opened, people who asked to rent. Counts only.">
      {label && <span className="trio__label">{label}</span>}
      <span><b>{n(c.impressions)}</b> shown</span>
      <span><b>{n(c.views)}</b> opened</span>
      <span><b>{n(c.enquiries)}</b> asked</span>
    </span>
  );
}

export function NumberCards({ counts, days }: { counts: Counts | undefined; days: number }) {
  const c = counts ?? { impressions: 0, views: 0, enquiries: 0 };
  const rows: Array<[string, number, string]> = [
    ["Shown in searches", c.impressions, "Times your homes appeared in a list"],
    ["Pages opened", c.views, "Times someone opened a home"],
    ["Asked to rent", c.enquiries, "People who sent a request"],
  ];
  return (
    <div className="stat3">
      {rows.map(([title, value, hint]) => (
        <div key={title} className="stat3__item" title={hint}>
          <b>{n(value)}</b>
          <span>{title}</span>
        </div>
      ))}
      <p className="stat3__foot">Last {days} days. Your own visits are not counted.</p>
    </div>
  );
}
