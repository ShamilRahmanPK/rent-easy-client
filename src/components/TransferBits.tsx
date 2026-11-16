import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, type Transfer, type TransferKind, type TransferStatus } from "../lib/transferTypes";

export function TransferStatusTag({ status }: { status: TransferStatus }) {
  const tone = STATUS_TONE[status];
  return <span className={`tag${tone === "muted" ? "" : ` tag--${tone}`}`}>{STATUS_LABEL[status]}</span>;
}

export function TransferKindTag({ kind }: { kind: TransferKind }) {
  return <span className="tag">{KIND_LABEL[kind]}</span>;
}

export const propertyKindLabel = (kind: Transfer["property"]["kind"]) => (kind === "house" ? "House" : kind === "flat" ? "Flat" : "Whole building");
