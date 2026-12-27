import { z } from "zod";

/** Same limits as the studios_legal_len constraint. "" clears a field. */
export const LEGAL_MAX = { legalName: 200, legalForm: 100, legalNumber: 60, legalAddress: 300, director: 120 } as const;
const line = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(max)).transform((s) => s || null);

export const LegalInput = z.object({
  legalName: line(LEGAL_MAX.legalName), legalForm: line(LEGAL_MAX.legalForm), legalNumber: line(LEGAL_MAX.legalNumber),
  legalAddress: line(LEGAL_MAX.legalAddress), director: line(LEGAL_MAX.director),
}).transform((v) => ({
  legal_name: v.legalName, legal_form: v.legalForm, legal_number: v.legalNumber, legal_address: v.legalAddress, legal_director: v.director,
}));

/** What a live studio must give: the dashboard asks for these until they are there. */
export const legalMissing = (s: { legal_name: string | null; legal_number: string | null; legal_address: string | null }) =>
  !s.legal_name || !s.legal_number || !s.legal_address;
