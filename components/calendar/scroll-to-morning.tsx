"use client";

import { useEffect, useRef } from "react";

/** The hour grid opens scrolled to 07:00, like Google and Apple Calendar. */
export function ScrollToMorning({ hourHeight, children, className }: { hourHeight: number; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = hourHeight * 7;
  }, [hourHeight]);
  return (
    <div ref={ref} className={className} data-testid="calendar-scroll">
      {children}
    </div>
  );
}
