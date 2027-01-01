import type { NavItem, NavSection, ViewId } from '../types/navigation';

export const DEFAULT_VIEW: ViewId = 'overview';

export const NAV_SECTIONS: NavSection[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'intelligence', label: 'Analysis Modules' },
  { id: 'records', label: 'Source Data' },
];

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    breadcrumbLabel: 'Overview',
    description: 'Entity profile, source dataset summary, and platform module directory.',
    section: 'workspace',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
  {
    id: 'financials',
    label: 'Financials',
    breadcrumbLabel: 'Financials',
    description: 'Revenue, profit, margin trends, and unit-normalized account visualisations.',
    section: 'intelligence',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
  {
    id: 'corporate',
    label: 'Corporate Info',
    breadcrumbLabel: 'Corporate Info',
    description: 'Directors, shareholder counts, share allotments, and loan records over time.',
    section: 'intelligence',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
  {
    id: 'timeline',
    label: 'Company Timeline',
    breadcrumbLabel: 'Company Timeline',
    description: 'Chronological corporate history covering incorporation, capital, debt, and leadership.',
    section: 'intelligence',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
  {
    id: 'data-quality',
    label: 'Data Quality',
    breadcrumbLabel: 'Data Quality',
    description: 'Automated audit for duplicate records, date formats, missing years, and unit anomalies.',
    section: 'intelligence',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
  {
    id: 'filings',
    label: 'Source Filings',
    breadcrumbLabel: 'Source Filings',
    description: 'Structured ledger view and raw record inspection backed by filings.json.',
    section: 'records',
    stageLabel: 'Active',
    isModuleSlot: false,
  },
];

export function getNavItem(viewId: ViewId): NavItem {
  return NAV_ITEMS.find((item) => item.id === viewId) ?? NAV_ITEMS[0];
}

export function isValidViewId(value: string): value is ViewId {
  return NAV_ITEMS.some((item) => item.id === value);
}
