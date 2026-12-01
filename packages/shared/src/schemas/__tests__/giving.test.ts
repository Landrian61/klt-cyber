import { describe, expect, it } from 'vitest';
import {
  bankDetailsSchema,
  givingCategorySchema,
  givingMethodDetailsSchema,
  mobileMoneyDetailsSchema,
  referenceFormatSchema,
} from '../giving';

// Spec 0028, AC-15
describe('givingCategorySchema', () => {
  it('trims, uppercases the code and drops an empty description', () => {
    expect(givingCategorySchema.parse({ name: ' Tithe ', description: '', referenceCode: 'tithe' })).toEqual({
      name: 'Tithe',
      description: undefined,
      referenceCode: 'TITHE',
    });
  });
  it.each([
    { name: '', referenceCode: 'TITHE' },
    { name: 'x'.repeat(61), referenceCode: 'TITHE' },
    { name: 'Tithe', referenceCode: 'T' },
    { name: 'Tithe', referenceCode: 'ABCDEFGHIJKLM' },
    { name: 'Tithe', referenceCode: 'TI THE' },
    { name: 'Tithe', referenceCode: 'TITHE-1' },
    { name: 'Tithe', referenceCode: 'TITHE', description: 'x'.repeat(201) },
  ])('rejects %o', (input) => {
    expect(givingCategorySchema.safeParse(input).success).toBe(false);
  });
});

// AC-16
describe('bankDetailsSchema', () => {
  const valid = {
    kind: 'bank' as const,
    bankName: 'Absa',
    accountName: 'Kingdom Life Tabernacle',
    accountNumber: '6001 2345 67',
    branch: 'Kampala Road',
    note: '',
  };
  it('strips spaces from the account number and drops an empty note', () => {
    const parsed = bankDetailsSchema.parse(valid);
    expect(parsed.accountNumber).toBe('6001234567');
    expect(parsed.note).toBeUndefined();
  });
  it.each(['12345', '1'.repeat(21), '60012A4567'])('rejects account number %s', (accountNumber) => {
    expect(bankDetailsSchema.safeParse({ ...valid, accountNumber }).success).toBe(false);
  });
  it('rejects an empty branch', () => {
    expect(bankDetailsSchema.safeParse({ ...valid, branch: ' ' }).success).toBe(false);
  });
});

// AC-17
describe('mobileMoneyDetailsSchema', () => {
  const valid = {
    kind: 'mtn' as const,
    dialPattern: '*165*3*{PAY_NUMBER}*{AMOUNT}#',
    payNumber: '77 4821',
    recipientName: 'KINGDOM LIFE TABERNACLE',
  };
  it('accepts and normalises', () => {
    expect(mobileMoneyDetailsSchema.parse(valid).payNumber).toBe('774821');
  });
  it.each(['123', '1'.repeat(16), '77A821'])('rejects pay number %s', (payNumber) => {
    expect(mobileMoneyDetailsSchema.safeParse({ ...valid, payNumber }).success).toBe(false);
  });
  it('rejects a pattern without {AMOUNT}', () => {
    expect(mobileMoneyDetailsSchema.safeParse({ ...valid, dialPattern: '*165*{PAY_NUMBER}#' }).success).toBe(false);
  });
  it('picks the right branch of the union', () => {
    expect(givingMethodDetailsSchema.parse(valid).kind).toBe('mtn');
  });
});

// AC-20
describe('referenceFormatSchema', () => {
  it('accepts the default', () => {
    expect(referenceFormatSchema.parse('{CATEGORY}-{SURNAME}')).toBe('{CATEGORY}-{SURNAME}');
  });
  it('rejects one without {CATEGORY}', () => {
    expect(referenceFormatSchema.safeParse('GIVE-{SURNAME}').success).toBe(false);
  });
});
