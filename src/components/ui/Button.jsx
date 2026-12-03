const variants = {
  primary: "kh-btn kh-btn-primary",
  secondary: "kh-btn kh-btn-secondary",
  ghost: "kh-btn kh-btn-ghost",
  danger: "kh-btn kh-btn-danger",
  accent: "kh-btn kh-btn-accent",
};

export default function Button({ children, variant = "primary", className = "", type = "button", ...props }) {
  return (
    <button type={type} className={`${variants[variant] || variants.primary} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}
