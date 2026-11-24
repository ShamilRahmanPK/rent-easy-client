import type { MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "./Toast";
import "../styles/saved.css";

interface IdsResponse {
  ids: string[];
}

// A heart that saves a home for later. One small request (the ids) fills in every heart on the page.
export function SaveHomeButton({ unitId, variant = "overlay" }: { unitId: string; variant?: "overlay" | "inline" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const queryClient = useQueryClient();

  const ids = useQuery({ queryKey: ["saved", "ids"], queryFn: () => api.get<IdsResponse>("/saved/homes/ids"), enabled: Boolean(user), staleTime: 60_000 });
  const saved = ids.data?.ids.includes(unitId) ?? false;

  const toggle = useMutation({
    mutationFn: (next: boolean) => (next ? api.put(`/saved/homes/${unitId}`) : api.delete(`/saved/homes/${unitId}`)),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ["saved", "ids"] });
      const previous = queryClient.getQueryData<IdsResponse>(["saved", "ids"]);
      const current = previous?.ids ?? [];
      queryClient.setQueryData<IdsResponse>(["saved", "ids"], { ids: next ? [...new Set([...current, unitId])] : current.filter((id) => id !== unitId) });
      return { previous };
    },
    onError: (error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(["saved", "ids"], context.previous);
      toast.error(error);
    },
    onSuccess: (_data, next) => toast.success(next ? "Saved. Find it under Saved." : "Removed from saved."),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["saved", "ids"] });
      queryClient.invalidateQueries({ queryKey: ["saved", "homes"] });
    },
  });

  const click = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) return navigate("/login", { state: { from: location.pathname + location.search } });
    toggle.mutate(!saved);
  };

  const label = saved ? "Remove from saved" : "Save this home";
  return (
    <button type="button" className={`savebtn savebtn--${variant}${saved ? " savebtn--on" : ""}`} aria-pressed={saved} aria-label={label} title={label} onClick={click}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.4-9.4C1.3 7.6 3.4 4.5 6.6 4.5c1.9 0 3.5 1 5.4 3.1 1.9-2.1 3.5-3.1 5.4-3.1 3.2 0 5.3 3.1 4 6.6-1.9 4.8-9.4 9.4-9.4 9.4z" /></svg>
      {variant === "inline" && <span>{saved ? "Saved" : "Save"}</span>}
    </button>
  );
}
