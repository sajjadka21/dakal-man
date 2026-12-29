import type { OperatorId, OperatorMeta, TechType } from '../types/tower';

export const OPERATORS: Record<OperatorId, OperatorMeta> = {
  mci: {
    id: 'mci',
    nameFa: 'همراه اول',
    nameEn: 'MCI',
    shortName: 'همراه اول',
    color: '#008B9A',
    textColor: '#FFFFFF',
    mnc: '432-11',
  },
  irancell: {
    id: 'irancell',
    nameFa: 'ایرانسل',
    nameEn: 'MTN Irancell',
    shortName: 'ایرانسل',
    color: '#F5A623',
    textColor: '#1C1917',
    mnc: '432-35',
  },
  rightel: {
    id: 'rightel',
    nameFa: 'رایتل',
    nameEn: 'RighTel',
    shortName: 'رایتل',
    color: '#8E2462',
    textColor: '#FFFFFF',
    mnc: '432-20',
  },
  shatel: {
    id: 'shatel',
    nameFa: 'شاتل موبایل',
    nameEn: 'Shatel Mobile',
    shortName: 'شاتل',
    color: '#1D4ED8',
    textColor: '#FFFFFF',
    mnc: '432-08',
  },
  tci: {
    id: 'tci',
    nameFa: 'مخابرات ایران',
    nameEn: 'TCI',
    shortName: 'مخابرات',
    color: '#0F766E',
    textColor: '#FFFFFF',
  },
  other: {
    id: 'other',
    nameFa: 'سایر اپراتورها',
    nameEn: 'Other',
    shortName: 'سایر',
    color: '#EA580C',
    textColor: '#FFFFFF',
  },
  unknown: {
    id: 'unknown',
    nameFa: 'نامشخص در نقشه',
    nameEn: 'Unspecified',
    shortName: 'نامشخص',
    color: '#64748B',
    textColor: '#FFFFFF',
  },
};

export const OPERATOR_ORDER: OperatorId[] = [
  'mci',
  'irancell',
  'rightel',
  'shatel',
  'tci',
  'other',
  'unknown',
];

export const TECH_META: Record<
  TechType,
  { id: TechType; label: string; colorClass: string; badgeBg: string; badgeText: string }
> = {
  '5G': {
    id: '5G',
    label: '5G',
    colorClass: 'bg-emerald-600 text-white',
    badgeBg: '#059669',
    badgeText: '#FFFFFF',
  },
  '4G': {
    id: '4G',
    label: '4G / LTE',
    colorClass: 'bg-sky-600 text-white',
    badgeBg: '#0284C7',
    badgeText: '#FFFFFF',
  },
  '3G': {
    id: '3G',
    label: '3G',
    colorClass: 'bg-amber-500 text-slate-950',
    badgeBg: '#F59E0B',
    badgeText: '#0F172A',
  },
  '2G': {
    id: '2G',
    label: '2G / GSM',
    colorClass: 'bg-slate-600 text-white',
    badgeBg: '#475569',
    badgeText: '#FFFFFF',
  },
  unknown: {
    id: 'unknown',
    label: 'ثبت‌نشده',
    colorClass: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    badgeBg: '#94A3B8',
    badgeText: '#0F172A',
  },
};

export const TECH_ORDER: TechType[] = ['5G', '4G', '3G', '2G', 'unknown'];
