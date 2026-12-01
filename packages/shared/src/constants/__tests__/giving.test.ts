import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REFERENCE_FORMAT,
  buildBankReference,
  buildDialCode,
  buildDialUri,
  buildGivingAlertBody,
  cleanReferenceSurname,
  dialPatternProblem,
  diffGivingMethodDetails,
  formatGivingAmount,
  givingMethodLabel,
  givingNumberChanged,
  isValidGivingAmount,
  maskDigits,
  normaliseDigits,
  referenceFormatProblem,
  type BankDetails,
  type MobileMoneyDetails,
} from '../giving';

// Spec 0028, AC-5: the table the spec requires, row for row.
describe('buildBankReference', () => {
  it.each([
    ['{CATEGORY}-{SURNAME}', 'TITHE', 'Okello', 'TITHE-OKELLO'],
    ['{CATEGORY}-{SURNAME}', 'TITHE', '', 'TITHE'],
    ['{CATEGORY}-{SURNAME}', 'BLDG', "O'Brien-Nsubuga", 'BLDG-OBRIENNSUBUGA'],
    ['{CATEGORY}-{SURNAME}', 'SEED', 'Mukasá', 'SEED-MUKASA'],
    ['GIVE {SURNAME} {CATEGORY}', 'TITHE', '', 'GIVE TITHE'],
    [
      '{CATEGORY}/{SURNAME}/KLT2026PLEDGEFUND',
      'MISSIONS12',
      'Ssekandiwanyana',
      'MISSIONS12/SSEKANDIWAN/KLT2026PLEDGEFUND',
    ],
  ])('%s with %s and "%s" gives %s', (format, code, surname, expected) => {
    expect(buildBankReference(format, code, surname)).toBe(expected);
  });

  it('never exceeds 40 characters and never cuts the category code', () => {
    const reference = buildBankReference(
      '{CATEGORY}/{SURNAME}/KLT2026PLEDGEFUND',
      'MISSIONS12',
      'Ssekandiwanyana',
    );
    expect(reference).toHaveLength(40);
    expect(reference.startsWith('MISSIONS12/')).toBe(true);
  });

  it('treats a surname with no letters as empty', () => {
    expect(buildBankReference(DEFAULT_REFERENCE_FORMAT, 'TITHE', "123 '-")).toBe('TITHE');
  });

  it('removes the separator before when there is none after', () => {
    expect(buildBankReference('X {CATEGORY}/{SURNAME}', 'TITHE', '')).toBe('X TITHE');
  });

  it('keeps a format with no surname token as is', () => {
    expect(buildBankReference('KLT {CATEGORY}', 'TITHE', 'Okello')).toBe('KLT TITHE');
  });
});

describe('cleanReferenceSurname', () => {
  it('strips accents, uppercases, keeps A to Z and caps at 20', () => {
    expect(cleanReferenceSurname('Ñámà')).toBe('NAMA');
    expect(cleanReferenceSurname('a'.repeat(25))).toBe('A'.repeat(20));
  });
});

// AC-7
describe('isValidGivingAmount', () => {
  it.each(['1', '5000', '999999999'])('accepts %s', (value) => {
    expect(isValidGivingAmount(value)).toBe(true);
  });
  it.each(['', '0', '05000', '1000000000', '5,000', '50.5', '-1', ' 5000'])('rejects "%s"', (value) => {
    expect(isValidGivingAmount(value)).toBe(false);
  });
  it('formats with thousands separators', () => {
    expect(formatGivingAmount('10000')).toBe('10,000');
    expect(formatGivingAmount(999999999)).toBe('999,999,999');
    expect(formatGivingAmount('12')).toBe('12');
  });
});

// AC-8, AC-17, AC-18
describe('buildDialCode', () => {
  it('puts the amount in as raw digits', () => {
    expect(buildDialCode('*165*3*{PAY_NUMBER}*{AMOUNT}#', '123 456', '5000')).toBe('*165*3*123456*5000#');
  });
  it('encodes # for the dialer', () => {
    expect(buildDialUri('*165*3*123456*5000#')).toBe('tel:*165*3*123456*5000%23');
  });
});

describe('dialPatternProblem', () => {
  it('accepts a valid pattern', () => {
    expect(dialPatternProblem('*165*3*{PAY_NUMBER}*{AMOUNT}#')).toBeNull();
    expect(dialPatternProblem('*185*9*{AMOUNT}*{PAY_NUMBER}#')).toBeNull();
  });
  it.each([
    '165*3*{PAY_NUMBER}*{AMOUNT}#',
    '*165*3*{PAY_NUMBER}*{AMOUNT}',
    '*165*3*{AMOUNT}#',
    '*165*{PAY_NUMBER}*{PAY_NUMBER}*{AMOUNT}#',
    '*165*{PAY_NUMBER}*{AMOUNT}*{AMOUNT}#',
    '*165*A*{PAY_NUMBER}*{AMOUNT}#',
    '*165 *{PAY_NUMBER}*{AMOUNT}#',
  ])('rejects %s', (pattern) => {
    expect(dialPatternProblem(pattern)).not.toBeNull();
  });
});

// AC-20
describe('referenceFormatProblem', () => {
  it.each([DEFAULT_REFERENCE_FORMAT, '{CATEGORY}', 'GIVE {SURNAME} {CATEGORY}', 'KLT/{CATEGORY}'])(
    'accepts %s',
    (format) => {
      expect(referenceFormatProblem(format)).toBeNull();
    },
  );
  it.each([
    ['too short', 'AB'],
    ['too long', `{CATEGORY}-${'X'.repeat(31)}`],
    ['no category', 'GIVE-{SURNAME}'],
    ['category twice', '{CATEGORY}{CATEGORY}'],
    ['surname twice', '{CATEGORY}{SURNAME}{SURNAME}'],
    ['lowercase', 'give {CATEGORY}'],
    ['other symbol', '{CATEGORY}_{SURNAME}'],
  ])('rejects %s', (_, format) => {
    expect(referenceFormatProblem(format)).not.toBeNull();
  });
});

// AC-19, AC-24, AC-27
const mtn: MobileMoneyDetails = {
  kind: 'mtn',
  dialPattern: '*165*3*{PAY_NUMBER}*{AMOUNT}#',
  payNumber: '774821',
  recipientName: 'KINGDOM LIFE TABERNACLE',
};
const bank: BankDetails = {
  kind: 'bank',
  bankName: 'Absa',
  accountName: 'Main account',
  accountNumber: '6001234567',
  branch: 'Kampala Road',
};

describe('normaliseDigits and maskDigits', () => {
  it('strips spaces', () => {
    expect(normaliseDigits(' 0772 123\t456 ')).toBe('0772123456');
  });
  it('masks to the last four digits', () => {
    expect(maskDigits('77 4821')).toBe('••4821');
  });
});

describe('diffGivingMethodDetails', () => {
  it('lists every field as new on create', () => {
    expect(diffGivingMethodDetails(null, bank)).toEqual([
      { field: 'Bank name', new: 'Absa' },
      { field: 'Account name', new: 'Main account' },
      { field: 'Account number', new: '6001234567' },
      { field: 'Branch', new: 'Kampala Road' },
    ]);
  });
  it('treats a difference only in spaces as no change', () => {
    expect(diffGivingMethodDetails(mtn, { ...mtn, payNumber: '77 48 21' })).toEqual([]);
    expect(givingNumberChanged(mtn, { ...mtn, payNumber: '77 48 21' })).toBe(false);
  });
  it('lists only the fields that changed', () => {
    expect(diffGivingMethodDetails(mtn, { ...mtn, payNumber: '777730' })).toEqual([
      { field: 'Pay number', old: '774821', new: '777730' },
    ]);
    expect(givingNumberChanged(mtn, { ...mtn, payNumber: '777730' })).toBe(true);
  });
  it('treats an empty note as absent', () => {
    expect(diffGivingMethodDetails(bank, { ...bank, note: '' })).toEqual([]);
    expect(diffGivingMethodDetails(bank, { ...bank, note: 'Use your name' })).toEqual([
      { field: 'Note', old: undefined, new: 'Use your name' },
    ]);
  });
});

describe('givingMethodLabel', () => {
  it('names the method', () => {
    expect(givingMethodLabel(mtn)).toBe('MTN');
    expect(givingMethodLabel({ ...mtn, kind: 'airtel' })).toBe('Airtel');
    expect(givingMethodLabel(bank)).toBe('Absa: Main account');
  });
});

describe('buildGivingAlertBody', () => {
  const base = { methodLabel: 'MTN', actorName: 'Jane Nabirye', actorRoleLabel: 'Finance HOD' };
  it('masks numbers', () => {
    expect(
      buildGivingAlertBody({
        ...base,
        action: 'updated',
        changes: [{ field: 'Pay number', old: '774821', new: '777730' }],
      }),
    ).toBe('MTN pay number changed by Jane Nabirye (Finance HOD): ••4821 → ••7730');
  });
  it('shows no values for a dial pattern change', () => {
    const body = buildGivingAlertBody({
      ...base,
      action: 'updated',
      changes: [{ field: 'Dial pattern', old: '*165*{PAY_NUMBER}*{AMOUNT}#', new: '*166*{PAY_NUMBER}*{AMOUNT}#' }],
    });
    expect(body).toBe('MTN dial code changed by Jane Nabirye (Finance HOD).');
    expect(body).not.toContain('165');
  });
  it('masks numbers among several changes', () => {
    const body = buildGivingAlertBody({
      ...base,
      action: 'updated',
      changes: [
        { field: 'Pay number', old: '774821', new: '777730' },
        { field: 'Recipient name', old: 'KLT', new: 'KINGDOM LIFE TABERNACLE' },
      ],
    });
    expect(body).not.toContain('774821');
    expect(body).toContain('••7730');
    expect(body).toContain('KINGDOM LIFE TABERNACLE');
  });
  it('names a switch', () => {
    expect(buildGivingAlertBody({ ...base, action: 'switched_off', changes: [] })).toBe(
      'MTN switched off by Jane Nabirye (Finance HOD).',
    );
  });
});
