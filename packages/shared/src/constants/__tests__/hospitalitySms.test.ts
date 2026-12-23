import { describe, expect, it } from 'vitest';
import {
  HOSPITALITY_ERROR_CODES,
  HOSPITALITY_ERROR_MESSAGES,
  HOSPITALITY_MESSAGE_TEMPLATES,
  SMS_MAX_PARTS,
  fillHospitalityBody,
} from '../hospitality';
import {
  countSmsParts,
  describeNextService,
  estimateSmsCost,
  fillSmsFor,
  formatNextService,
  formatServiceTime,
  isBuiltInTemplateId,
  isFinalSmsStatus,
  isValidServiceTime,
  lowCreditAction,
  mergeSmsTemplates,
  nextServiceDateKey,
  parseAtBalance,
  parseAtDeliveryReport,
  parseAtSendResponse,
  smsFitsParts,
  thankYouVisitDays,
  usesPlaceholder,
} from '../hospitalitySms';

// Spec 0033: Hospitality SMS's pure rules (AC-20, shared half).

/** A Kampala wall clock time as an instant (Kampala is UTC+3). */
function kampala(iso: string): number {
  return Date.parse(`${iso}+03:00`);
}

describe('countSmsParts (AC-14)', () => {
  it('counts plain text as GSM, 160 in one part', () => {
    expect(countSmsParts('a'.repeat(160))).toEqual({
      characters: 160,
      parts: 1,
      unicode: false,
      perPart: 160,
    });
  });

  it('splits GSM text into parts of 153 past 160', () => {
    expect(countSmsParts('a'.repeat(161)).parts).toBe(2);
    expect(countSmsParts('a'.repeat(306)).parts).toBe(2);
    expect(countSmsParts('a'.repeat(307)).parts).toBe(3);
    expect(countSmsParts('a'.repeat(161)).perPart).toBe(153);
  });

  it('counts the extension characters as two', () => {
    const text = `${'a'.repeat(158)}€`;
    expect(countSmsParts(text)).toMatchObject({ characters: 160, parts: 1, unicode: false });
    expect(countSmsParts(`${'a'.repeat(159)}{`).parts).toBe(2);
  });

  it('treats GSM accented letters as plain', () => {
    expect(countSmsParts('Café à Kampala').unicode).toBe(false);
  });

  it('switches to Unicode for any other character, at 70 then 67', () => {
    expect(countSmsParts(`${'a'.repeat(69)}’`)).toMatchObject({ unicode: true, parts: 1, perPart: 70 });
    expect(countSmsParts(`${'a'.repeat(70)}’`)).toMatchObject({ unicode: true, parts: 2, perPart: 67 });
    expect(countSmsParts('a'.repeat(134) + '’').parts).toBe(3);
  });

  it('counts an emoji as two Unicode characters', () => {
    expect(countSmsParts('🙏')).toMatchObject({ characters: 2, parts: 1, unicode: true });
  });

  it('says an empty text is no parts and cannot be sent', () => {
    expect(countSmsParts('').parts).toBe(0);
    expect(smsFitsParts('')).toBe(false);
  });

  it('allows up to the part limit and no more', () => {
    expect(smsFitsParts('a'.repeat(153 * SMS_MAX_PARTS))).toBe(true);
    expect(smsFitsParts('a'.repeat(153 * SMS_MAX_PARTS + 1))).toBe(false);
  });

  it('keeps each built in wording within one or two GSM parts with sample values', () => {
    for (const { body } of Object.values(HOSPITALITY_MESSAGE_TEMPLATES)) {
      const filled = fillSmsFor(
        body,
        { firstName: 'Christopher', visitDate: '2026-12-20' },
        { nextService: 'Sunday 27 December at 10:00 AM', appLink: 'https://kltcyber.church/app' },
      );
      expect(filled.unicode).toBe(false);
      expect(filled.parts).toBeLessThanOrEqual(2);
    }
  });
});

describe('fillHospitalityBody and fillSmsFor (AC-8)', () => {
  it('fills every placeholder', () => {
    const text = fillHospitalityBody(
      'Hi {firstName}, thanks for {visitDate}. See you {nextService}: {appLink}',
      {
        firstName: 'Grace',
        visitDate: '2026-12-20',
        nextService: 'Sunday 27 December',
        appLink: 'https://x.y',
      },
    );
    expect(text).toBe('Hi Grace, thanks for 20 December. See you Sunday 27 December: https://x.y');
  });

  it('leaves no raw brace and closes the gap a missing value leaves', () => {
    const text = fillHospitalityBody('Hi {firstName}, see you {nextService}.', { firstName: 'Grace' });
    expect(text).toBe('Hi Grace, see you.');
    expect(text).not.toContain('{');
  });

  it('keeps line breaks the HOD typed', () => {
    expect(fillHospitalityBody('Hi {firstName}\nGod bless', { firstName: 'Grace' })).toBe('Hi Grace\nGod bless');
  });

  it('returns the parts for the filled text, not the template', () => {
    const filled = fillSmsFor('{firstName}', { firstName: 'a'.repeat(170) }, { nextService: '' });
    expect(filled.parts).toBe(2);
  });

  it('finds a placeholder', () => {
    expect(usesPlaceholder('Get it: {appLink}', 'appLink')).toBe(true);
    expect(usesPlaceholder('Get it', 'appLink')).toBe(false);
  });
});

describe('the next service (AC-8, AC-18)', () => {
  it('is the coming Sunday on a weekday', () => {
    // Wednesday 23 December 2026, Kampala.
    expect(nextServiceDateKey(kampala('2026-12-23T12:00:00'), 0)).toBe('2026-12-27');
  });

  it('is today on the service day with no time set', () => {
    expect(nextServiceDateKey(kampala('2026-12-27T20:00:00'), 0)).toBe('2026-12-27');
  });

  it('is today before the service time and next week after it', () => {
    expect(nextServiceDateKey(kampala('2026-12-27T08:59:00'), 0, '09:00')).toBe('2026-12-27');
    expect(nextServiceDateKey(kampala('2026-12-27T09:00:00'), 0, '09:00')).toBe('2027-01-03');
  });

  it('uses the Kampala day, not the UTC one', () => {
    // 22:30 UTC on Saturday is 01:30 on Sunday in Kampala.
    expect(nextServiceDateKey(Date.parse('2026-12-26T22:30:00Z'), 0, '09:00')).toBe('2026-12-27');
  });

  it('words it with the weekday and the time', () => {
    expect(formatNextService('2026-12-27')).toBe('Sunday 27 December');
    expect(formatNextService('2026-12-27', '09:00')).toBe('Sunday 27 December at 9:00 AM');
    expect(describeNextService(kampala('2026-12-23T12:00:00'), 3, '18:30')).toBe(
      'Wednesday 23 December at 6:30 PM',
    );
  });

  it('formats and checks times', () => {
    expect(formatServiceTime('00:05')).toBe('12:05 AM');
    expect(formatServiceTime('12:00')).toBe('12:00 PM');
    expect(isValidServiceTime('09:00')).toBe(true);
    expect(isValidServiceTime('9:00')).toBe(false);
    expect(isValidServiceTime('24:00')).toBe(false);
  });
});

describe('the estimate (AC-5)', () => {
  it('multiplies parts by the price, or says nothing with no price', () => {
    expect(estimateSmsCost(12, 35)).toBe(420);
    expect(estimateSmsCost(12, undefined)).toBeNull();
    expect(estimateSmsCost(0, 35)).toBe(0);
  });
});

describe('mergeSmsTemplates (AC-12)', () => {
  it('lists the three built in wordings first, with edits applied, then the HOD’s own A to Z', () => {
    const merged = mergeSmsTemplates([
      { _id: 'row2', label: 'Zebra', body: 'z' },
      { _id: 'row1', systemKey: 'follow_up', label: 'Checking in', body: 'Edited' },
      { _id: 'row3', label: 'Apple', body: 'a' },
    ]);
    expect(merged.map((t) => t.id)).toEqual([
      'first_visit_thanks',
      'follow_up',
      'app_invite',
      'row3',
      'row2',
    ]);
    expect(merged[0]).toMatchObject({ edited: false, body: HOSPITALITY_MESSAGE_TEMPLATES.first_visit_thanks.body });
    expect(merged[1]).toMatchObject({ edited: true, body: 'Edited' });
  });

  it('tells built in ids from stored ones', () => {
    expect(isBuiltInTemplateId('app_invite')).toBe(true);
    expect(isBuiltInTemplateId('k17abc')).toBe(false);
  });
});

describe('parseAtSendResponse (AC-9)', () => {
  const answer = (recipient: Record<string, unknown>) => ({
    SMSMessageData: { Message: 'Sent to 1/1 Total Cost: UGX 30.0000', Recipients: [recipient] },
  });

  it('reads an accepted message with its id and cost', () => {
    expect(
      parseAtSendResponse(
        answer({ statusCode: 101, status: 'Success', messageId: 'ATXid_1', cost: 'UGX 30.0000', number: '+256' }),
      ),
    ).toEqual({ accepted: true, statusCode: 101, status: 'Success', messageId: 'ATXid_1', cost: 'UGX 30.0000', reason: undefined });
  });

  it('reads a refusal in plain words', () => {
    const result = parseAtSendResponse(
      answer({ statusCode: 403, status: 'InvalidPhoneNumber', messageId: 'None', cost: '0' }),
    );
    expect(result).toMatchObject({ accepted: false, statusCode: 403, reason: 'The phone number is not valid' });
    expect(result.messageId).toBeUndefined();
  });

  it('never reads an unknown shape as sent', () => {
    expect(parseAtSendResponse(null).accepted).toBe(false);
    expect(parseAtSendResponse({ SMSMessageData: { Message: 'InvalidSenderId', Recipients: [] } })).toMatchObject({
      accepted: false,
      status: 'InvalidSenderId',
    });
    expect(parseAtSendResponse(answer({ statusCode: 101, status: 'Success' })).accepted).toBe(false);
  });
});

describe('parseAtDeliveryReport (AC-10)', () => {
  it('reads Success as delivered', () => {
    expect(parseAtDeliveryReport({ id: 'ATXid_1', status: 'Success', phoneNumber: '+256' })).toEqual({
      messageId: 'ATXid_1',
      status: 'delivered',
      providerStatus: 'Success',
      reason: undefined,
    });
  });

  it('reads Failed and Rejected with the reason in plain words', () => {
    expect(parseAtDeliveryReport({ id: 'x', status: 'Failed', failureReason: 'InsufficientCredit' })).toMatchObject({
      status: 'failed',
      reason: 'Not enough SMS credit',
    });
    expect(parseAtDeliveryReport({ id: 'x', status: 'Rejected', failureReason: 'Weird' })).toMatchObject({
      status: 'failed',
      reason: 'Africa’s Talking said: Weird',
    });
  });

  it('keeps in between statuses as sent and ignores the rest', () => {
    expect(parseAtDeliveryReport({ id: 'x', status: 'Buffered' })?.status).toBe('sent');
    expect(parseAtDeliveryReport({ id: 'x', status: 'Queued' })?.status).toBeNull();
    expect(parseAtDeliveryReport({ status: 'Success' })).toBeNull();
  });
});

describe('parseAtBalance and the low credit warning (AC-15)', () => {
  it('reads a UGX balance', () => {
    expect(parseAtBalance({ UserData: { balance: 'UGX 12345.5000' } })).toEqual({
      amountUgx: 12345.5,
      text: 'UGX 12345.5000',
    });
  });

  it('keeps another currency as text only', () => {
    expect(parseAtBalance({ UserData: { balance: 'KES 10.0000' } })).toEqual({ text: 'KES 10.0000' });
  });

  it('gives null for an unreadable answer', () => {
    expect(parseAtBalance({})).toBeNull();
  });

  it('warns once below the level and clears at or above it', () => {
    expect(lowCreditAction(19_999, 20_000, false)).toBe('warn');
    expect(lowCreditAction(10_000, 20_000, true)).toBe('none');
    expect(lowCreditAction(20_000, 20_000, true)).toBe('clear');
    expect(lowCreditAction(50_000, 20_000, false)).toBe('none');
    expect(lowCreditAction(undefined, 20_000, false)).toBe('none');
  });
});

describe('statuses and days', () => {
  it('treats delivered, not delivered and not sent as final', () => {
    expect(isFinalSmsStatus('delivered')).toBe(true);
    expect(isFinalSmsStatus('failed')).toBe(true);
    expect(isFinalSmsStatus('not_sent')).toBe(true);
    expect(isFinalSmsStatus('sent')).toBe(false);
    expect(isFinalSmsStatus('queued')).toBe(false);
  });

  it('gives the thank you job today and yesterday in Kampala', () => {
    expect(thankYouVisitDays(Date.parse('2026-12-23T15:30:00Z'))).toEqual({
      today: '2026-12-23',
      yesterday: '2026-12-22',
    });
  });
});

describe('SMS error sentences', () => {
  it('has a sentence for every new code', () => {
    for (const code of HOSPITALITY_ERROR_CODES.filter((c) => c.startsWith('HOSPITALITY_SMS_'))) {
      expect(HOSPITALITY_ERROR_MESSAGES[code].length).toBeGreaterThan(10);
    }
  });
});
