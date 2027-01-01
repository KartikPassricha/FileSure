export type MonetaryUnit = 'rupees' | 'lakhs' | 'crores';

export type FilingForm =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director left'
  | 'Director joined';

interface BaseFiling {
  id: string;
  form: FilingForm;
  filed: string;
  financial_year: string | null;
}

export interface IncorporationFiling extends BaseFiling {
  form: 'Incorporation';
  financial_year: null;
  directors: string[];
  capital_inr: number;
}

export interface AccountsFiling extends BaseFiling {
  form: 'Accounts';
  financial_year: string;
  unit: MonetaryUnit;
  revenue: number;
  profit: number;
  note?: string;
}

export interface AnnualReturnFiling extends BaseFiling {
  form: 'Annual return';
  financial_year: string;
  shareholders: number;
}

export interface ShareAllotmentFiling extends BaseFiling {
  form: 'Share allotment';
  financial_year: null;
  shares: number;
  raised_inr: number;
}

export interface LoanRegisteredFiling extends BaseFiling {
  form: 'Loan registered';
  financial_year: null;
  lender: string;
  amount_inr: number;
}

export interface LoanRepaidFiling extends BaseFiling {
  form: 'Loan repaid';
  financial_year: null;
  lender: string;
  amount_inr: number;
}

export interface DirectorLeftFiling extends BaseFiling {
  form: 'Director left';
  financial_year: null;
  name: string;
}

export interface DirectorJoinedFiling extends BaseFiling {
  form: 'Director joined';
  financial_year: null;
  name: string;
}

export type FilingRecord =
  | IncorporationFiling
  | AccountsFiling
  | AnnualReturnFiling
  | ShareAllotmentFiling
  | LoanRegisteredFiling
  | LoanRepaidFiling
  | DirectorLeftFiling
  | DirectorJoinedFiling;

export interface FilingsDataset {
  note: string;
  company: string;
  filings: FilingRecord[];
}

export interface FormCount {
  form: FilingForm;
  count: number;
}

export interface DatasetSummary {
  company: string;
  shortName: string;
  entityType: string;
  sourceNote: string;
  totalRecords: number;
  uniqueRecordIds: number;
  uniqueForms: number;
  accountsRecords: number;
  observedFinancialYears: number;
  dateSpanLabel: string;
  incorporationDate: string | null;
  formCounts: FormCount[];
}
