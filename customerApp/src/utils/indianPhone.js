const normalizeNationalDigits = value => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const digits = String(value).replace(/\D/g, '');
  let nationalNumber;

  if (digits.length === 10) {
    nationalNumber = digits;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    nationalNumber = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    nationalNumber = digits.slice(1);
  } else if (digits.length === 14 && digits.startsWith('0091')) {
    nationalNumber = digits.slice(4);
  } else {
    return '';
  }

  return /^[6-9]\d{9}$/.test(nationalNumber) ? nationalNumber : '';
};

export const getIndianNationalPhone = value => normalizeNationalDigits(value);

export const normalizeIndianPhone = value => {
  const nationalNumber = normalizeNationalDigits(value);
  return nationalNumber ? `+91${nationalNumber}` : '';
};

export const normalizeIndianPhoneInput = value => {
  const digits =
    typeof value === 'string' || typeof value === 'number'
      ? String(value).replace(/\D/g, '')
      : '';
  return normalizeNationalDigits(value) || digits;
};
