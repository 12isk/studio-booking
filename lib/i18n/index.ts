import { fr, type Dictionary } from "./fr";
import { en } from "./en";
export type Locale = "fr" | "en";
export const dictionaries: Record<Locale, Dictionary> = { fr, en };
export const getDictionary = (locale: string | null | undefined): Dictionary => (locale === "en" ? en : fr);
