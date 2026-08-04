import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #1d4ed8 0%, #2563eb 55%, #3b82f6 100%)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 140,
            height: 140,
            borderRadius: 32,
            background: "rgba(255,255,255,0.14)",
            marginBottom: 40,
          }}
        >
          <svg width="84" height="84" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 21V6.5L12 3l8 3.5V21"
              stroke="white"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M9 21v-6h6v6" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <path
              d="M8.5 12.5l2.2 2.2L16 10"
              stroke="#4ade80"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 700, color: "white", letterSpacing: -2 }}>
          CondoSync
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "rgba(255,255,255,0.88)", marginTop: 18 }}>
          Gastos comunes al día, sin planillas
        </div>
      </div>
    ),
    { ...size }
  );
}
