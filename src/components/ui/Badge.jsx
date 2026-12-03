const variants = {
  primary: "kh-badge kh-badge-primary",
  accent: "kh-badge kh-badge-accent",
  danger: "kh-badge kh-badge-danger",
  muted: "kh-badge kh-badge-muted",
  success: "kh-badge kh-badge-success",
};

export default function Badge({ children, variant = "muted", className = "" }) {
  return <span className={`${variants[variant] || variants.muted} ${className}`.trim()}>{children}</span>;
}
