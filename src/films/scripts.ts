// The films there are, as words only: safe for the server, the tests and the text version.
import { AI_LABEL } from "../player/ai-label.ts";
import { match } from "./match/script.ts";
import type { Film } from "./types.ts";
import { voices } from "./voices/script.ts";

// Claude wrote these scripts. The label is put on here, so that a new film can't forget it.
export const FILMS: readonly Film[] = [voices, match].map((f) => ({ ...f, narration: AI_LABEL }));

export const filmById = (id: string) => FILMS.find((f) => f.id === id);
