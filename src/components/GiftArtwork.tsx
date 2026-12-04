export function GiftArtwork({ revealed = false }: { revealed?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`gift-art${revealed ? " gift-art--revealed" : ""}`}
      fill="none"
      role="img"
      viewBox="0 0 360 330"
    >
      <rect className="gift-art__ground" height="330" rx="18" width="360" />
      <path className="gift-art__paper" d="M92 137h178v128H92z" />
      <path className="gift-art__lid" d="M78 120h206v31H78z" />
      <path className="gift-art__wrap" d="M166 120h30v145h-30z" />
      <path className="gift-art__ribbon" d="M181 120c-45-5-70-34-50-47 21-14 48 10 50 47Z" />
      <path className="gift-art__ribbon" d="M181 120c45-5 70-34 50-47-21-14-48 10-50 47Z" />
      <path className="gift-art__tag-line" d="M220 160h65l32 29-32 29h-65z" />
      <circle className="gift-art__tag-hole" cx="230" cy="189" r="3" />
      <path className="gift-art__tag-string" d="M226 189c-2-29-8-45-22-53" />
      <path className="gift-art__tag-copy" d="M247 185h30M247 194h21" />
      <path className="gift-art__ground-mark" d="M48 282h264" />
      <path className="gift-art__spark" d="M69 94v14m-7-7h14M291 91v11m-5.5-5.5h11" />
    </svg>
  );
}
