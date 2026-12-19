import {
  Stethoscope,
  HeartPulse,
  Brain,
  Bone,
  Baby,
  Sparkles,
  HeartHandshake,
  Ear,
  Eye,
  Smile,
  ShieldAlert,
  Activity,
  Droplets,
  Wind,
  Pill,
  ShieldCheck,
  Ribbon,
  Scissors,
  Accessibility,
  ClipboardCheck,
  LucideIcon,
} from 'lucide-react';
import { Language, MedicalCategory } from '../types';

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  Stethoscope,
  HeartPulse,
  Brain,
  Bone,
  Baby,
  Sparkles,
  HeartHandshake,
  Ear,
  Eye,
  Smile,
  ShieldAlert,
  Activity,
  Droplets,
  Wind,
  Pill,
  ShieldCheck,
  Ribbon,
  Scissors,
  Accessibility,
  ClipboardCheck,
};

export function getCategoryIcon(iconName?: string): LucideIcon {
  return (iconName && CATEGORY_ICON_MAP[iconName]) || Stethoscope;
}

export function getLocalizedCategoryName(cat: Partial<MedicalCategory>, lang: Language): string {
  if (lang === 'hi') return cat.nameHi || cat.nameEn || cat.name || '';
  if (lang === 'te') return cat.nameTe || cat.nameEn || cat.name || '';
  return cat.nameEn || cat.name || '';
}

export function getLocalizedCategoryDescription(cat: Partial<MedicalCategory>, lang: Language): string {
  if (lang === 'hi') return cat.descriptionHi || cat.description || '';
  if (lang === 'te') return cat.descriptionTe || cat.description || '';
  return cat.description || '';
}
