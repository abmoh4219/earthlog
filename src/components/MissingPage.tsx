"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// A story can leave its edition when the edition is rebuilt with later news (ADR-0021), so a
// shared link may point at a film that is gone: offer that day's edition instead of a dead end.
// The 404 page is one static file for every address, so the date is read in the browser.
export function MissingPage() {
  const [date, setDate] = useState<string>();
  useEffect(() => {
    setDate(
      window.location.pathname.match(/^\/(?:story|embed)\/(\d{4}-\d{2}-\d{2})\/[^/]+\/?$/)?.[1],
    );
  }, []);
  const day =
    date &&
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  return (
    <>
      <h1 className="font-serif text-4xl text-moon sm:text-5xl">
        {day ? "This film is no longer here" : "This page doesn't exist"}
      </h1>
      <p className="mt-4 text-lg text-dust">
        {day
          ? `The ${day} edition was updated as more news came in, and this story may have been merged into another one or left out.`
          : "The link may be old or mistyped."}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        {day && (
          <Link
            href={`/edition/${date}`}
            className="rounded-full bg-moon px-5 py-2.5 font-medium text-void"
          >
            See the {day} edition
          </Link>
        )}
        <Link
          href="/now"
          className="rounded-full border border-moon/25 px-5 py-2.5 font-medium text-moon"
        >
          What just happened
        </Link>
      </div>
    </>
  );
}
