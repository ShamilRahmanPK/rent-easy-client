import { createContext, useContext, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A ticket page has a drawer for messages. Pages that show a conversation put it in a MessagePanel:
// inside a ticket the conversation moves to the drawer and a small card stays in its place; anywhere else it shows as before.
export interface MessageDrawer {
  target: HTMLElement | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  // Each panel tells the page how many messages it holds, so the header button can show it.
  report: (id: string, count: number | null) => void;
}
export const MessageDrawerContext = createContext<MessageDrawer | null>(null);

interface Props {
  id?: string;
  title?: string;
  count: number;
  // One line about the newest message, shown on the card.
  latest?: string;
  className?: string;
  children: ReactNode;
}

export default function MessagePanel({ id = "messages", title = "Messages", count, latest, className, children }: Props) {
  const drawer = useContext(MessageDrawerContext);
  const report = drawer?.report;
  useEffect(() => {
    report?.(id, count);
    return () => report?.(id, null);
  }, [report, id, count]);

  if (!drawer || !drawer.target) return <section className={className}>{children}</section>;
  return (
    <>
      <section className="msgcard">
        <div>
          <h3>{title}</h3>
          <p className="muted small">{count === 0 ? "No messages yet." : `${count} message${count === 1 ? "" : "s"}${latest ? ` · ${latest}` : ""}`}</p>
        </div>
        <button type="button" className="btn" onClick={() => drawer.setOpen(true)}>{drawer.open ? "Showing on the right" : "Open messages"}</button>
      </section>
      {createPortal(<div className={`msgdrawer__panel ${className ?? ""}`}>{children}</div>, drawer.target)}
    </>
  );
}
