export default function Skeleton({ width = "100%", height = "16px", radius = "8px", className = "" }) {
  return (
    <div
      className={`kh-skeleton ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}
