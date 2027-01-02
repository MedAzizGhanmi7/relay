"use client";

import { useEffect } from "react";

/**
 * Last-resort boundary if the root layout itself fails. It replaces the whole
 * document, so it must render <html> and <body> and cannot rely on the Root
 * layout's metadata or fonts. Styles are inline so the message stays readable
 * even if the stylesheet did not load.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Root layout failed to render:", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f3efe6",
          color: "#16211b",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <main
          style={{
            maxWidth: "30rem",
            textAlign: "center",
            background: "#fbf8f2",
            border: "1px solid #16211b",
            borderRadius: "1.5rem",
            padding: "2rem",
            boxShadow: "8px 8px 0 0 #16211b",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "0.7rem",
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "#56625b",
            }}
          >
            Relay
          </p>
          <h1
            style={{
              margin: "0.75rem 0 0",
              fontSize: "1.9rem",
              lineHeight: 1.05,
              letterSpacing: "-0.03em",
            }}
          >
            Relay could not load.
          </h1>
          <p style={{ margin: "0.75rem 0 0", lineHeight: 1.6, color: "#46534b" }}>
            Something went wrong while starting the page. Your data is safe.
            Try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: "1.5rem",
              height: "2.75rem",
              padding: "0 1.4rem",
              borderRadius: "999px",
              border: "1px solid #16211b",
              background: "#f25a2b",
              color: "#16211b",
              fontSize: "0.9rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
