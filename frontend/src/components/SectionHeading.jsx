export default function SectionHeading({ eyebrow, title, description, align = "left", light = false }) {
  return (
    <header className={`kc-section-heading ${align === "center" ? "kc-section-heading-center" : ""} ${light ? "kc-section-heading-light" : ""}`}>
      {eyebrow && <p className="kc-eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {description && <p className="kc-section-description">{description}</p>}
    </header>
  );
}
