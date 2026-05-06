// Brazilian formatters and field limits used across registration and profile editing.

const onlyDigits = (v: string) => v.replace(/\D/g, '');

export const FIELD_LIMITS = {
  name: 80,
  bio: 300,
  company: 120,
  address: 160,
  role: 60,
  email: 254,
  city: 60,
  street: 120,
} as const;

// CNPJ: 14 digits → 00.000.000/0000-00
export const formatCNPJ = (raw: string) => {
  const d = onlyDigits(raw).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
};

// CNAE: 7 digits → 00.00-0/00
export const formatCNAE = (raw: string) => {
  const d = onlyDigits(raw).slice(0, 7);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2, 4)}-${d.slice(4)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 4)}-${d.slice(4, 5)}/${d.slice(5)}`;
};

// Phone: BR mobile/fixed → (00) 00000-0000 or (00) 0000-0000
export const formatPhoneBR = (raw: string) => {
  const d = onlyDigits(raw).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

// CEP: 8 digits → 00000-000
export const formatCEP = (raw: string) => {
  const d = onlyDigits(raw).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
};

// State: 2 uppercase letters
export const formatStateUF = (raw: string) =>
  raw.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2);

// Length validators (digit-counting for masked values)
export const isValidCNPJ = (v: string) => onlyDigits(v).length === 14;
export const isValidCNAE = (v: string) => onlyDigits(v).length === 7;
export const isValidPhoneBR = (v: string) => {
  const len = onlyDigits(v).length;
  return len === 10 || len === 11;
};
export const isValidCEP = (v: string) => onlyDigits(v).length === 8;