import {
  getIndianNationalPhone,
  normalizeIndianPhone,
  normalizeIndianPhoneInput,
} from '../src/utils/indianPhone';

describe('Indian phone normalization', () => {
  it.each([
    ['9399741051', '9399741051'],
    ['+91 93997-41051', '9399741051'],
    ['919399741051', '9399741051'],
    ['09399741051', '9399741051'],
    ['0091 9399741051', '9399741051'],
  ])('normalizes %s without dropping subscriber digits', (input, national) => {
    expect(getIndianNationalPhone(input)).toBe(national);
    expect(normalizeIndianPhone(input)).toBe('+919399741051');
    expect(normalizeIndianPhoneInput(input)).toBe(national);
  });

  it.each(['93997410', '+1 9399741051', '91939974105', '1234567890'])(
    'rejects invalid or incomplete number %s without truncating it',
    input => {
      expect(getIndianNationalPhone(input)).toBe('');
      expect(normalizeIndianPhone(input)).toBe('');
    },
  );

  it('keeps partially typed national digits editable', () => {
    expect(normalizeIndianPhoneInput('93997')).toBe('93997');
  });
});
