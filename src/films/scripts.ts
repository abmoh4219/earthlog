// The films there are, as words only: safe for the server, the tests and the text version.
import { match } from "./match/script.ts";
import type { FilmScript } from "./types.ts";
import { voices } from "./voices/script.ts";

export const FILMS: readonly FilmScript[] = [voices, match];

export const filmById = (id: string) => FILMS.find((f) => f.id === id);
