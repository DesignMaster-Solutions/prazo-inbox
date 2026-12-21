// Which local calendar applies to a notice, read from the organ that issued it (DJEN `nomeOrgao`).
// The origin code in the case number is not used: an appeal keeps the code of the first court.
// The closed days live in courts.js, the same file as in the prazo-certo repo (checked there against the text of the acts).
// shortcut: only TJSP and TRT2 were read in an official act; for any other court the card says so.
import { COURTS, localDays, TRT2_EXTENSION } from './courts.js';
export { TRT2_EXTENSION };

const UF = { '8.26': 'SP', '5.02': 'SP', '5.15': 'SP', '8.19': 'RJ', '5.01': 'RJ' };
const COURT = { '8.26': 'TJSP', '5.02': 'TRT2' };
const CAPITAL = {
  TJSP: /Foro Central|Regional [IVX]+ - |Comarca de São Paulo|C[âa]mara|Órgão Especial/,
  TRT2: /de São Paulo\b|VTSP|Turma|^SD[CI]\b/, // panels sit in the capital
};

export function placeOf({ process = '', organ = '' }) {
  const code = process.match(/\.(\d\.\d{2})\.\d{4}$/)?.[1], court = COURT[code], name = organ || '';
  const city = !court ? '' : CAPITAL[court].test(name) ? 'São Paulo'
    : Object.keys(COURTS[court].cities).find((c) => name.endsWith(`de ${c}`)) || '';
  return { uf: UF[code] || '', local: localDays(court, city) };
}
