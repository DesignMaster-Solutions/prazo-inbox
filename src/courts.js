// Days a São Paulo court is closed in 2027 beyond the national and state holidays, copied from the acts that close them.
// A day with no court business does not count (CPC 216 and 219), and neither starts nor ends a period (CPC 224 §1).
// shortcut: 2027 only, three courts; add next year's acts when they are published.
const days = (reason, ...dates) => dates.map((d) => ({ date: `2027-${d}`, reason }));

const TJSP_ACT = 'TJSP, Provimento CSM 2850/2026: sem expediente';
const TRT2_ACT = 'TRT2, Portaria GP 19/2026: sem expediente';
const TRF3_ACT = 'TRF3, Portarias CATRF3R 59/2026 e CJF3R 867/2026: sem expediente';
const city = (name, ...dates) => [name, days(`feriado municipal (${name})`, ...dates)];
// Portaria GP/CR 30/2026: periods stay suspended two more days, but the court is open, so publication is not affected.
export const TRT2_EXTENSION = 'TRT2, Portaria GP/CR 30/2026: prazos suspensos (não vale para medidas de urgência nem precatórios)';

export const COURTS = {
  TJSP: {
    closed: days(TJSP_ACT, '03-25', '05-28', '09-06', '10-11', '10-28', '11-01', '12-08'),
    // Only the capital: municipal holidays of the other comarcas were not read at the source.
    cities: Object.fromEntries([city('São Paulo', '01-25')]),
  },
  TRT2: {
    closed: [
      ...days(TRT2_EXTENSION, '01-21', '01-22').map((d) => ({ ...d, countingOnly: true })),
      ...days(TRT2_ACT, '02-10', '03-24', '03-25', '05-28', '08-11', '09-06', '10-11', '10-29', '11-01', '12-08'),
    ],
    // Every city in the annex; Corpus Christi (all of them) and weekends are already in the engine.
    cities: Object.fromEntries([
      city('São Paulo', '01-25'), city('Arujá', '06-08', '08-06'), city('Barueri', '06-24'), city('Caieiras', '12-14'),
      city('Cajamar', '01-20', '02-18'), city('Carapicuíba', '06-29'), city('Cotia', '04-02', '09-08'), city('Cubatão', '04-09'),
      city('Diadema'), city('Embu das Artes', '02-18', '10-07'), city('Ferraz de Vasconcelos', '10-14'), city('Franco da Rocha', '11-30'),
      city('Guarujá', '01-15'), city('Guarulhos'), city('Itapecerica da Serra'), city('Itapevi', '02-18', '10-28'),
      city('Itaquaquecetuba', '09-08'), city('Jandira'), city('Mauá'), city('Mogi das Cruzes', '07-26', '09-01'), city('Osasco', '02-19'),
      city('Poá'), city('Praia Grande', '06-29'), city('Ribeirão Pires', '03-19'), city('Santana do Parnaíba', '07-26'),
      city('Santo André', '04-08'), city('Santos', '01-26', '09-08'), city('São Bernardo do Campo', '08-20'),
      city('São Caetano do Sul', '07-28'), city('São Vicente', '01-22'), city('Suzano', '01-20', '04-02'),
      city('Taboão da Serra', '02-19', '10-01'),
    ]),
  },
  TRF3: {
    // Both acts (the Tribunal and the first-level courts) list these days, in São Paulo and in Mato Grosso do Sul.
    closed: days(TRF3_ACT, '03-24', '03-25', '05-28', '08-11', '09-06', '10-11', '10-29', '11-01', '12-08'),
    // Only the capital: holidays of the other cities are set by acts of each Diretoria do Foro, not read here.
    cities: Object.fromEntries([city('São Paulo', '01-25')]),
  },
};

/** @returns {{date:string, reason:string, countingOnly?:boolean}[]} */
export function localDays(court = '', cityName = '') {
  if (!court) {
    if (cityName) throw new Error(`city needs a court: choose ${Object.keys(COURTS).join(', ')}`);
    return [];
  }
  const c = COURTS[court];
  if (!c) throw new Error(`court ${court} not supported yet (supported: ${Object.keys(COURTS).join(', ')})`);
  if (cityName && !Object.hasOwn(c.cities, cityName))
    throw new Error(`city ${cityName} is not in the ${court} calendar read here (cities: ${Object.keys(c.cities).join(', ')}); leave it empty and check its municipal holidays, which can only move the date later`);
  return [...c.closed, ...(cityName ? c.cities[cityName] : [])];
}
