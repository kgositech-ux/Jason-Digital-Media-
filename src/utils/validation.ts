import type { LeadStatus, SocialPlatform } from '../types';

export const BLUEPRINT_LIMITS = {
  NAME_MAX: 120,
  PHONE_MIN: 3,
  PHONE_MAX: 40,
  EMAIL_MAX: 160,
  NOTES_MAX: 500,
  BIO_MAX: 400,
  TITLE_MAX: 140,
  POST_TITLE_MAX: 160,
  SUMMARY_MAX: 400,
  DESCRIPTION_MAX: 2000,
  CONTENT_MAX: 8000,
  MESSAGE_MAX: 1000,
  EMAIL_REGEX: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
} as const;

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'Instagram',
  'YouTube',
  'LinkedIn',
  'X / Twitter',
  'TikTok',
  'Facebook',
  'Google Search',
  'Referral',
];

export const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Converted',
];

export interface LeadFormInput {
  name: string;
  phone: string;
  email: string;
  socialPlatform: SocialPlatform;
  status: LeadStatus;
  notes?: string;
}

export function validateLeadInput(input: LeadFormInput): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const name = input.name.trim();
  const phone = input.phone.trim();
  const email = input.email.trim();
  const notes = (input.notes ?? '').trim();

  if (name.length < 1 || name.length > BLUEPRINT_LIMITS.NAME_MAX) {
    errors.push(`Full name is required (max ${BLUEPRINT_LIMITS.NAME_MAX} characters).`);
  }
  if (phone.length < BLUEPRINT_LIMITS.PHONE_MIN || phone.length > BLUEPRINT_LIMITS.PHONE_MAX) {
    errors.push(`Phone number must be between ${BLUEPRINT_LIMITS.PHONE_MIN} and ${BLUEPRINT_LIMITS.PHONE_MAX} characters.`);
  }
  if (email.length > BLUEPRINT_LIMITS.EMAIL_MAX || !BLUEPRINT_LIMITS.EMAIL_REGEX.test(email)) {
    errors.push('Please enter a valid email address.');
  }
  if (!SOCIAL_PLATFORMS.includes(input.socialPlatform)) {
    errors.push('Select a valid social platform.');
  }
  if (!LEAD_STATUSES.includes(input.status)) {
    errors.push('Select a valid lead status.');
  }
  if (notes.length > BLUEPRINT_LIMITS.NOTES_MAX) {
    errors.push(`Notes cannot exceed ${BLUEPRINT_LIMITS.NOTES_MAX} characters.`);
  }

  return { valid: errors.length === 0, errors };
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
