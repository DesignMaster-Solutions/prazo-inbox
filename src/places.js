// Which local calendar applies to a notice, read from the organ that issued it (DJEN `nomeOrgao`).
// The origin code in the case number is not used: an appeal keeps the code of the first court.
// shortcut: only calendars read in an official act are here; for any other court the card says so.

// Decreto municipal 65.814/2026 (SP city 2027 calendar); TRT2 notice on Portaria GP/CR 30/2026 restarts the city on 26 Jan.
const SP_CITY = [{ date: '01-25', reason: 'feriado municipal (São Paulo): aniversário da cidade' }];
// TRT2 Portaria GP/CR 30/2026: periods stay suspended two more days; the court is open, so publication is not affected.
export const TRT2_EXTENSION = 'TRT2, Portaria GP/CR 30/2026: prazos suspensos';
const TRT2 = ['2027-01-21', '2027-01-22'].map((date) => ({ date, reason: TRT2_EXTENSION, countingOnly: true }));

const UF = { '8.26': 'SP', '5.02': 'SP', '5.15': 'SP', '8.19': 'RJ', '5.01': 'RJ' };
const CITY = {
  '8.26': /Foro Central|Regional [IVX]+ - |Comarca de São Paulo|C[âa]mara|Órgão Especial/,
  '5.02': /de São Paulo\b|VTSP|Turma|^SD[CI]\b/, // panels sit in the capital
};

export function placeOf({ process = '', organ = '' }) {
  const court = process.match(/\.(\d\.\d{2})\.\d{4}$/)?.[1];
  const city = !!CITY[court]?.test(organ || '');
  return { uf: UF[court] || '', local: [...(court === '5.02' ? TRT2 : []), ...(city ? SP_CITY : [])] };
}
