import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import "../styles/inbox.css";

export interface Task {
  to: string;
  title: string;
  hint?: string;
  // How many things are waiting. A task with nothing waiting is not shown.
  count: number;
  // Draws the eye: something is late or someone is waiting.
  hot?: boolean;
  action?: string;
}

// "What needs you right now": only the things that have something waiting, biggest worry first.
export function Inbox({ tasks, calm }: { tasks: Task[]; calm: ReactNode }) {
  const waiting = tasks.filter((task) => task.count > 0);
  if (waiting.length === 0) return <div className="inbox__calm"><span aria-hidden="true">✓</span> {calm}</div>;
  return (
    <div className="inbox">
      {waiting.map((task) => (
        <Link key={task.to + task.title} to={task.to} className={`inbox__row${task.hot ? " is-hot" : ""}`}>
          <span className="inbox__count">{task.count}</span>
          <span><span className="inbox__title">{task.title}</span><br /><span className="inbox__hint">{task.hint}</span></span>
          <span className="inbox__go">{task.action ?? "Open"} →</span>
        </Link>
      ))}
    </div>
  );
}

// A few clear doors to the areas used less often, so the menu can stay short.
export function Hub({ items }: { items: { to: string; title: string; text: string; count?: number }[] }) {
  return (
    <div className="hub">
      {items.map((item) => (
        <Link key={item.to} to={item.to} className="hub__card">
          <b>{item.title}{item.count ? <span className="count">{item.count}</span> : null}</b>
          <span>{item.text}</span>
        </Link>
      ))}
    </div>
  );
}
