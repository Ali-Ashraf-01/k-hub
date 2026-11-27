export default function ImageCredit({ credit, className = "" }) {
  if (!credit) return null;

  return (
    <small className={`image-credit ${className}`.trim()}>
      Photo:{" "}
      <a href={credit.photoUrl} target="_blank" rel="noreferrer">
        2011 World Men&apos;s Handball Championship by Guillaume Baviere
      </a>
      {" · "}
      <a href={credit.licenseUrl} target="_blank" rel="noreferrer">
        CC BY 2.0
      </a>
      {" · cropped"}
    </small>
  );
}
