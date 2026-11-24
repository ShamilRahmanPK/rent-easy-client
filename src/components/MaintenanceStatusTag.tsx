import { STATUS_LABEL, STATUS_TONE, type MaintenanceStatus } from "../lib/maintenanceTypes";

export default function MaintenanceStatusTag({ status }: { status: MaintenanceStatus }) {
  const tone = STATUS_TONE[status];
  return <span className={`tag${tone === "muted" ? "" : ` tag--${tone}`}`}>{STATUS_LABEL[status]}</span>;
}
