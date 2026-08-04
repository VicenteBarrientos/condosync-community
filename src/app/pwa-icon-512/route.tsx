import { ImageResponse } from "next/og";

function Logo({ scale }: { scale: number }) {
  const s = 24 * scale;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <path d="M4 21V6.5L12 3l8 3.5V21" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 21v-6h6v6" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.5 12.5l2.2 2.2L16 10" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export async function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2563eb" }}>
        <Logo scale={13.3} />
      </div>
    ),
    { width: 512, height: 512 }
  );
}
