import type { ProviderProfileData } from './api';

export type ProfileReminderTarget =
  | 'personal'
  | 'contact'
  | 'location'
  | 'professional'
  | 'rates'
  | 'phone_modal'
  | 'address_modal'
  | 'kyc_modal'
  | 'selfie_modal'
  | 'bank_modal';

export interface MissingProfileField {
  key: string;
  label: string;
  target: ProfileReminderTarget;
}

interface ProfileFieldRule extends MissingProfileField {
  isMissing: (profile: ProviderProfileData) => boolean;
}

function hasText(value?: string | null): boolean {
  return Boolean(value && String(value).trim().length > 0);
}

function hasPositiveNumber(value?: number | string | null): boolean {
  return value !== null && value !== undefined && String(value).trim() !== '' && Number(value) > 0;
}

const PROFILE_FIELD_RULES: ProfileFieldRule[] = [
  {
    key: 'phone',
    label: 'Phone Number',
    target: 'phone_modal',
    isMissing: (p) => !hasText(p.phone),
  },
  {
    key: 'email',
    label: 'Email Address',
    target: 'contact',
    isMissing: (p) => !hasText(p.email),
  },
  {
    key: 'location_address',
    label: 'Full Service Address',
    target: 'location',
    isMissing: (p) => !hasText(p.location_address),
  },
  {
    key: 'landmark',
    label: 'Nearby Landmark',
    target: 'location',
    isMissing: (p) => !hasText(p.landmark),
  },
  {
    key: 'pincode',
    label: 'Pincode',
    target: 'location',
    isMissing: (p) => !hasText(p.pincode),
  },
  {
    key: 'id_proof',
    label: 'Government ID Proof',
    target: 'kyc_modal',
    isMissing: (p) => {
      const badge = (p.progress?.pillars?.id_proof?.badge || '').toLowerCase();
      const ver = (p.verified_status || '').toLowerCase();
      return !p.progress?.pillars?.id_proof?.done && badge !== 'under review' && ver !== 'approved' && ver !== 'under_review';
    },
  },
  {
    key: 'selfie',
    label: 'Live Camera Selfie / Photo',
    target: 'selfie_modal',
    isMissing: (p) => !p.progress?.pillars?.selfie?.done && !hasText(p.avatar_url),
  },
  {
    key: 'full_name',
    label: 'Full Name',
    target: 'personal',
    isMissing: (p) => !hasText(p.full_name),
  },
  {
    key: 'gender',
    label: 'Gender',
    target: 'personal',
    isMissing: (p) => !hasText(p.gender),
  },
  {
    key: 'dob',
    label: 'Date of Birth',
    target: 'personal',
    isMissing: (p) => !hasText(p.dob),
  },
  {
    key: 'age',
    label: 'Age',
    target: 'personal',
    isMissing: (p) => !hasPositiveNumber(p.age),
  },
  {
    key: 'company_name',
    label: 'Company / Shop Name',
    target: 'personal',
    isMissing: (p) => Boolean(p.has_company) && !hasText(p.company_name),
  },
  {
    key: 'whatsapp_number',
    label: 'WhatsApp Number',
    target: 'contact',
    isMissing: (p) => !hasText(p.whatsapp_number),
  },
  {
    key: 'alt_phone_number',
    label: 'Alternate Phone Number',
    target: 'contact',
    isMissing: (p) => !hasText(p.alt_phone_number),
  },
  {
    key: 'permanent_address',
    label: 'Permanent Home Address',
    target: 'location',
    isMissing: (p) => !hasText(p.permanent_address),
  },
  {
    key: 'city',
    label: 'City',
    target: 'location',
    isMissing: (p) => !hasText(p.city),
  },
  {
    key: 'state',
    label: 'State',
    target: 'location',
    isMissing: (p) => !hasText(p.state),
  },
  {
    key: 'about_me',
    label: 'About Me / Bio',
    target: 'professional',
    isMissing: (p) => !hasText(p.about_me),
  },
  {
    key: 'years_of_experience',
    label: 'Years of Experience',
    target: 'professional',
    isMissing: (p) => p.years_of_experience === null || p.years_of_experience === undefined || String(p.years_of_experience).trim() === '',
  },
  {
    key: 'languages_spoken',
    label: 'Languages Spoken',
    target: 'professional',
    isMissing: (p) => !hasText(p.languages_spoken),
  },
  {
    key: 'preferred_work_type',
    label: 'Preferred Work Type',
    target: 'professional',
    isMissing: (p) => !hasText(p.preferred_work_type),
  },
  {
    key: 'working_hours',
    label: 'Working Hours',
    target: 'professional',
    isMissing: (p) => !hasText(p.working_hours),
  },
  {
    key: 'available_from',
    label: 'Available From Date',
    target: 'professional',
    isMissing: (p) => !hasText(p.available_from),
  },
  {
    key: 'service_description',
    label: 'Service Description',
    target: 'professional',
    isMissing: (p) => !hasText(p.service_description),
  },
  {
    key: 'hourly_rate',
    label: 'Hourly Rate',
    target: 'rates',
    isMissing: (p) => !hasPositiveNumber(p.hourly_rate),
  },
  {
    key: 'daily_rate',
    label: 'Daily Rate',
    target: 'rates',
    isMissing: (p) => !hasPositiveNumber(p.daily_rate),
  },
  {
    key: 'monthly_rate',
    label: 'Monthly Rate',
    target: 'rates',
    isMissing: (p) => !hasPositiveNumber(p.monthly_rate),
  },
  {
    key: 'expected_salary',
    label: 'Expected Salary',
    target: 'rates',
    isMissing: (p) => !hasPositiveNumber(p.expected_salary),
  },
  {
    key: 'bank_account',
    label: 'Payout Bank Account',
    target: 'bank_modal',
    isMissing: (p) => !hasText(p.bank_account?.account_number),
  },
];

/**
 * Return the ordered list of blank/missing Provider profile information fields.
 */
export function getMissingProviderProfileFields(profile: ProviderProfileData | null): MissingProfileField[] {
  if (!profile) return [];
  return PROFILE_FIELD_RULES
    .filter((rule) => rule.isMissing(profile))
    .map(({ key, label, target }) => ({ key, label, target }));
}
