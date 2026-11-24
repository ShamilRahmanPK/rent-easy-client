import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Lease, TenancyLease } from "../lib/leaseTypes";
import { LEASE_STATUS_LABEL, LEASE_TAG_TONE } from "../lib/leaseTypes";
import { useToast } from "./Toast";
import { StatusTag } from "./ui";
import "../styles/lease.css";

interface Props {
  tenancyId: string;
  compact?: boolean;
  // When a list already loaded the leases (GET /leases), pass what it found so no extra request is made per row.
  // `lease` null means "no lease yet". `canCreate` says whether this person may make one.
  lease?: Lease | null;
  canCreate?: boolean;
}

// "Make lease agreement" or a link to the existing one, with its status. Shows nothing when there is neither.
export default function LeaseButton({ tenancyId, compact, lease: preloaded, canCreate: preloadedCanCreate }: Props) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const preset = preloaded !== undefined;

  const query = useQuery({
    queryKey: ["lease", "tenancy", tenancyId],
    queryFn: () => api.get<TenancyLease>(`/tenancies/${tenancyId}/lease`),
    enabled: !preset,
  });

  const make = useMutation({
    mutationFn: () => api.post<Lease>(`/tenancies/${tenancyId}/lease`, {}),
    onSuccess: (lease) => {
      queryClient.invalidateQueries({ queryKey: ["lease"] });
      queryClient.invalidateQueries({ queryKey: ["leases"] });
      navigate(`/leases/${lease.id}`);
    },
    onError: toast.error,
  });

  const lease = preset ? preloaded : query.data?.lease ?? null;
  const canCreate = preset ? Boolean(preloadedCanCreate) : Boolean(query.data?.canCreate);
  if (!preset && !query.data) return null;

  if (lease && lease.status !== "Cancelled") {
    return (
      <span className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
        <StatusTag value={LEASE_TAG_TONE[lease.status]} label={LEASE_STATUS_LABEL[lease.status]} />
        <Link className="link small" to={`/leases/${lease.id}`}>{compact ? "Open" : "Lease agreement"}</Link>
      </span>
    );
  }
  if (!canCreate) return null;
  return (
    <button type="button" className="link small" disabled={make.isPending} onClick={() => make.mutate()}>
      {make.isPending ? "Making…" : "Make lease agreement"}
    </button>
  );
}
