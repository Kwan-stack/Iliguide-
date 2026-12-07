export type VisitorField = 'fullName' | 'address' | 'gender' | 'nationality';
export type VisitorInformation = { fullName: string; address: string; gender: string; nationality: string; isPwd: boolean; disabilityCategory: string; pwdIdPhoto: File | null; pwdIdPreview: string; pwdIdUploading: boolean };

export const requiredVisitorFields = (slug: string): VisitorField[] => {
  if (slug === 'timoga-cold-springs') return ['fullName', 'address'];
  if (slug === 'tinago-falls' || slug === 'sikyop-agri-tourism-adventure') return ['fullName', 'address', 'gender'];
  if (slug === 'mimbalot-falls') return ['fullName', 'address', 'gender', 'nationality'];
  return [];
};

export const emptyVisitorInformation = (count: number): VisitorInformation[] =>
  Array.from({ length: count }, () => ({ fullName: '', address: '', gender: '', nationality: '', isPwd: false, disabilityCategory: '', pwdIdPhoto: null, pwdIdPreview: '', pwdIdUploading: false }));

export const resizeVisitorInformation = (visitors: VisitorInformation[], count: number): VisitorInformation[] =>
  Array.from({ length: count }, (_, index) => visitors[index] ?? emptyVisitorInformation(1)[0]);

/** Number of visitors currently ticked as PWD. The checkboxes are the source of truth for the PWD count. */
export const pwdClaimCount = (visitors: VisitorInformation[]): number => visitors.filter((visitor) => visitor.isPwd).length;

/** When the PWD number box is lowered below the ticked visitors, untick the last ones so both agree (W22-G1). */
export const reconcilePwdSelection = (visitors: VisitorInformation[], count: number): VisitorInformation[] => {
  let remaining = Math.max(0, count);
  return visitors.map((visitor) => {
    if (!visitor.isPwd) return visitor;
    if (remaining > 0) { remaining -= 1; return visitor; }
    return { ...visitor, isPwd: false, disabilityCategory: '', pwdIdPhoto: null, pwdIdPreview: '' };
  });
};

export const pwdVisitorInformationComplete = (visitors: VisitorInformation[], pwdCount: number, enabled: boolean): boolean => {
  if (!enabled) return pwdCount === 0;
  const claims = visitors.filter((visitor) => visitor.isPwd);
  return claims.length === pwdCount && claims.every((visitor) => visitor.disabilityCategory && visitor.pwdIdPhoto);
};

export const completedVisitorCount = (visitors: VisitorInformation[], slug: string): number => {
  const fields = requiredVisitorFields(slug);
  return fields.length ? visitors.filter((visitor) => fields.every((field) => visitor[field].trim())).length : 0;
};

export const visitorInformationComplete = (visitors: VisitorInformation[], slug: string): boolean =>
  requiredVisitorFields(slug).length === 0 || completedVisitorCount(visitors, slug) === visitors.length;

export const visitorInformationPayload = (visitors: VisitorInformation[], slug: string) => {
  const fields = requiredVisitorFields(slug);
  if (!visitorInformationComplete(visitors, slug)) throw new Error('Complete visitor information for everyone in the reservation.');
  if (!fields.length) return [];
  return visitors.map((visitor) => Object.fromEntries(fields.map((field) => [
    ({ fullName: 'full_name', address: 'address', gender: 'gender', nationality: 'nationality' } as const)[field],
    visitor[field].trim(),
  ])));
};

export const parseVisitorInformation = (serialized: string | null, count: number): VisitorInformation[] | null => {
  if (!serialized) return null;
  try {
    const rows: unknown = JSON.parse(serialized);
    if (!Array.isArray(rows) || rows.length !== count || rows.some((row) => !row ||
      typeof row.fullName !== 'string' || typeof row.address !== 'string' ||
      typeof row.gender !== 'string' || typeof row.nationality !== 'string')) return null;
    return rows.map((row) => ({ ...row, isPwd: false, disabilityCategory: '', pwdIdPhoto: null, pwdIdPreview: '', pwdIdUploading: false })) as VisitorInformation[];
  } catch { return null; }
};
