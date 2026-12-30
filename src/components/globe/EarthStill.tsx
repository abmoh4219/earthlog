import Image from "next/image";
import earth from "./earth.webp";

/**
 * A still of our own globe (NASA Blue Marble and Black Marble, both credited in the footer),
 * where the 3D one will appear. 23 KB, so it is there at once; the 3D takes seconds.
 */
export function EarthStill({ className = "" }: { className?: string }) {
  return (
    <Image
      src={earth}
      alt=""
      unoptimized
      loading="eager"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
