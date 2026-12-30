"use client";

// A link to a film's page. Next.js fetches the page behind every link on screen, and a page of
// stories is a page of films: hundreds of KB that hold up what a slow connection needs first.
// This one fetches its film when a pointer, a finger or the keyboard comes to it.
import Link from "next/link";
import { type ComponentProps, useState } from "react";

export function FilmLink({
  onPointerEnter,
  onFocus,
  onTouchStart,
  ...props
}: ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  return (
    <Link
      {...props}
      prefetch={near ? null : false}
      onPointerEnter={(e) => {
        setNear(true);
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        setNear(true);
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        setNear(true);
        onTouchStart?.(e);
      }}
    />
  );
}
