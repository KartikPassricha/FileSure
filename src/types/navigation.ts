export type ViewId =
  | 'overview'
  | 'financials'
  | 'corporate'
  | 'timeline'
  | 'data-quality'
  | 'filings';

export type NavSectionId = 'workspace' | 'intelligence' | 'records';

export interface NavItem {
  id: ViewId;
  label: string;
  breadcrumbLabel: string;
  description: string;
  section: NavSectionId;
  stageLabel: string;
  isModuleSlot: boolean;
}

export interface NavSection {
  id: NavSectionId;
  label: string;
}
