/** Soft cinematic shading: keeps the HUD and captions legible over bright imagery. */
export function Vignette() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[5]">
      <div className="absolute inset-x-0 top-0 h-[34vh] bg-linear-to-b from-black/75 via-black/30 to-transparent" />
      {/* Phones: the title block reaches past the black bar, over the bright edge of the Earth.
          Dark to the end of its lines, then gone. */}
      <div className="absolute inset-x-0 top-0 h-60 bg-[linear-gradient(to_bottom,rgb(4_6_10/0.8)_60%,rgb(4_6_10/0.45)_78%,transparent)] sm:hidden" />
      <div className="absolute inset-x-0 bottom-0 h-[42vh] bg-linear-to-t from-black/80 via-black/35 to-transparent" />
      <div className="absolute inset-0 [background:radial-gradient(ellipse_at_center,transparent_55%,rgb(0_0_0/0.55)_100%)]" />
    </div>
  );
}
