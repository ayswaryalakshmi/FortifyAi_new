// app/layout.tsx
// Root layout — wraps entire application

import type { Metadata } from "next";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "FortifyAI — AI Image Forgery Detection",
  description:
    "Advanced AI-powered image forgery and deepfake detection platform. Verify image authenticity with cutting-edge neural analysis.",
  keywords: ["AI", "image forgery", "deepfake detection", "image authentication"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-screen bg-fortify-bg antialiased">
        {children}
        <ToastContainer
          position="top-right"
          autoClose={4000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="dark"
        />
      </body>
    </html>
  );
}
