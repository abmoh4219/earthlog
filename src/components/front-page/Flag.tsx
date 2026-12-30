/** Where it happened, in its true proportions. The place's name is always beside it. */
export function Flag({ code }: { code: string }) {
  // biome-ignore lint/performance/noImgElement: a tiny picture, there is nothing left to optimise
  return <img src={`/front/flags/${code.toLowerCase()}.webp`} alt="" loading="lazy" />;
}
