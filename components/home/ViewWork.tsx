"use client";

import { ArrowLink } from "@/components/ui/ArrowLink";

/** "See selected work": glides down to the cases (smoothly, not a jump). */
export default function ViewWork() {
  return (
    <ArrowLink
      down
      onClick={() => {
        const to = document.getElementById("cases");
        if (!to) return;
        if (window.__lenis) window.__lenis.scrollTo(to, { duration: 2.2, offset: -24, easing: (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2) });
        else to.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
    >
      See selected works
    </ArrowLink>
  );
}
