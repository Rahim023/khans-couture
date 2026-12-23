import React from "react";

export function Button({ children, variant = "primary", className = "", ...props }) {
  return <button className={`kc-button kc-button-${variant} ${className}`} {...props}>{children}</button>;
}

export function Badge({ children, tone = "gold", className = "" }) {
  return <span className={`kc-badge kc-badge-${tone} ${className}`}>{children}</span>;
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="kc-empty-state">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={`kc-skeleton ${className}`} aria-hidden="true" />;
}
