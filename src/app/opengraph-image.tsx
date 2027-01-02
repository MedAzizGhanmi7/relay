import { ImageResponse } from "next/og";

export const alt =
  "Relay — The shift ends. Nothing gets lost. A shift handoff log with receipts and automatic carry-forward.";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

/**
 * Landing page social card. Built with next/og at request time and cached by
 * the route handler; no external fonts or images are fetched.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0f241c",
          color: "#f3efe6",
          padding: "64px 72px",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Warm glow, echoing the landing hero */}
        <div
          style={{
            position: "absolute",
            top: -180,
            right: -140,
            width: 520,
            height: 520,
            borderRadius: 999,
            background:
              "radial-gradient(circle, rgba(242,90,43,0.55) 0%, rgba(242,90,43,0) 70%)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -220,
            left: -160,
            width: 480,
            height: 480,
            borderRadius: 999,
            background:
              "radial-gradient(circle, rgba(201,241,108,0.38) 0%, rgba(201,241,108,0) 70%)",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: "#f3efe6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="40" height="40" viewBox="0 0 32 32">
              <path
                d="M7 10.5h8.2c5.6 0 5.2 11.5 10.4 11.5"
                fill="none"
                stroke="#16211b"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="7" cy="10.5" r="2.8" fill="#16211b" />
              <circle cx="25.5" cy="22" r="2.8" fill="#f25a2b" />
            </svg>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            Relay
          </div>
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              padding: "10px 18px",
              borderRadius: 999,
              border: "1px solid rgba(243,239,230,0.22)",
              fontSize: 18,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#c9f16c",
            }}
          >
            Shift handoff log
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 84,
              lineHeight: 0.98,
              fontWeight: 800,
              letterSpacing: "-0.045em",
            }}
          >
            <div style={{ display: "flex", color: "#f3efe6" }}>The shift ends.</div>
            <div style={{ display: "flex", color: "#f3efe6" }}>
              <span style={{ color: "#ff7a4d" }}>Nothing</span>
              <span>&nbsp;gets lost.</span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              maxWidth: 760,
              fontSize: 26,
              lineHeight: 1.4,
              color: "rgba(243,239,230,0.78)",
            }}
          >
            One active handoff. Receipts when the next shift acknowledges.
            Unresolved work carries forward automatically.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            fontSize: 20,
            color: "rgba(243,239,230,0.72)",
          }}
        >
          <div
            style={{
              display: "flex",
              padding: "10px 18px",
              borderRadius: 999,
              background: "#f25a2b",
              color: "#16211b",
              fontWeight: 700,
            }}
          >
            A handoff with receipts
          </div>
          <div style={{ display: "flex" }}>Acknowledge · Resolve · Carry forward</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
