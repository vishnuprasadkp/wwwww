"use client";

import { useEffect, useState } from "react";

/** Round "back to top" button, bottom centre. Appears once you scroll. */
export default function ScrollUp() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 200);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <a
      href="#header"
      aria-label="Back to top"
      tabIndex={show ? 0 : -1}
      className={`group fixed bottom-3 left-[calc(50%-var(--nivvi,0px)/2)] z-10 h-[40px] w-[40px] -translate-x-1/2 transition-opacity duration-300 ${show ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <span className="absolute inset-0 rounded-full border border-white/60 bg-white/55 shadow-[0_4px_16px_rgba(18,18,18,0.12)] backdrop-blur-md backdrop-saturate-150" />
      <svg
        viewBox="0 0 18 18"
        className="absolute left-[13px] top-[13px] h-[14px] w-[14px] text-[#121212] transition-[top] duration-200 group-hover:top-[11px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M 9 18 L 9 0 M 18 9 L 9 0 L 0 9" />
      </svg>
    </a>
  );
}
