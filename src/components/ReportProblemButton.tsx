import { useState } from "react";
import ReportProblemModal from "./ReportProblemModal";

// A button that opens the "Report a problem" form. Pass tenancyId when the person rents more than one home.
export default function ReportProblemButton({ tenancyId, label = "Report a problem" }: { tenancyId?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>{label}</button>
      {open && <ReportProblemModal tenancyId={tenancyId} onClose={() => setOpen(false)} />}
    </>
  );
}
