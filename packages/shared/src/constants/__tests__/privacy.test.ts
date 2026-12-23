import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_DELETION_KEPT,
  ACCOUNT_DELETION_REMOVED,
  CHURCH_NAME,
  PRIVACY_CONTACT,
  PRIVACY_CONTACT_FALLBACK,
  PRIVACY_POLICY,
  PRIVACY_POLICY_PATH,
  PRIVACY_SECTION_ORDER,
  buildPrivacyPolicyUrl,
  formatPolicyDate,
  privacyContactParagraphs,
} from '../../index';

const sectionText = (id: string) => {
  const section = PRIVACY_POLICY.sections.find((s) => s.id === id);
  if (!section) throw new Error(`missing section ${id}`);
  return [section.heading, ...section.paragraphs, ...(section.bullets ?? []), ...(section.after ?? [])].join('\n');
};

describe('buildPrivacyPolicyUrl (AC-12)', () => {
  it('is null without a portal address', () => {
    expect(buildPrivacyPolicyUrl(undefined)).toBeNull();
    expect(buildPrivacyPolicyUrl(null)).toBeNull();
    expect(buildPrivacyPolicyUrl('')).toBeNull();
    expect(buildPrivacyPolicyUrl('   ')).toBeNull();
  });

  it('appends the shared path and drops trailing slashes', () => {
    expect(buildPrivacyPolicyUrl('https://portal.example.org')).toBe('https://portal.example.org/privacy');
    expect(buildPrivacyPolicyUrl('https://portal.example.org///')).toBe('https://portal.example.org/privacy');
    expect(PRIVACY_POLICY_PATH).toBe('/privacy');
  });
});

describe('PRIVACY_POLICY shape (AC-2, AC-19)', () => {
  it('has the sections in the fixed order', () => {
    expect(PRIVACY_POLICY.sections.map((s) => s.id)).toEqual([...PRIVACY_SECTION_ORDER]);
    expect(PRIVACY_POLICY.sections.map((s) => s.heading)).toEqual([
      'Who we are',
      'What we collect',
      'What we never collect',
      'How we use it',
      'Who can see it',
      'Services that help us run the app',
      'How long we keep it',
      'Your choices',
      'Contact',
    ]);
  });

  it('gives every section a heading and some content', () => {
    for (const section of PRIVACY_POLICY.sections) {
      expect(section.heading.trim()).not.toBe('');
      const content = [...section.paragraphs, ...(section.bullets ?? [])].filter((t) => t.trim() !== '');
      expect(content.length).toBeGreaterThan(0);
    }
  });

  it('only talks about selling, adverts and tracking in What we never collect', () => {
    for (const section of PRIVACY_POLICY.sections) {
      if (section.id === 'never') continue;
      expect(sectionText(section.id)).not.toMatch(/\bsell|advertis|\btrack/i);
    }
    expect(sectionText('never')).toMatch(/never sell/i);
  });

  it('shows the date as words', () => {
    expect(formatPolicyDate(PRIVACY_POLICY.updated)).toBe('23 December 2026');
    expect(formatPolicyDate('2026-01-05')).toBe('5 January 2026');
    expect(formatPolicyDate('not a date')).toBe('not a date');
  });
});

describe('policy facts (AC-4, AC-6, AC-7)', () => {
  it('says payments and amounts are never recorded', () => {
    expect(sectionText('never')).toMatch(/never records an amount/);
  });

  it('names each outside service once', () => {
    const services = sectionText('services');
    for (const name of ['Convex', 'Cloudflare', 'Expo', 'Sentry', 'Resend', 'Africa\u2019s Talking', 'Google']) {
      expect(services).toContain(name);
    }
  });

  it('repeats the deletion page lists, so the two cannot disagree', () => {
    const keep = PRIVACY_POLICY.sections.find((s) => s.id === 'keep')!;
    expect(keep.bullets).toEqual([...ACCOUNT_DELETION_REMOVED]);
    for (const item of ACCOUNT_DELETION_KEPT) {
      expect(sectionText('keep').toLowerCase()).toContain(item.slice(1).toLowerCase());
    }
  });
});

describe('Contact (AC-9)', () => {
  it('names the church and the address', () => {
    expect(sectionText('contact')).toContain(CHURCH_NAME);
    expect(sectionText('contact')).toContain(`Email: ${PRIVACY_CONTACT.email}`);
  });

  it('points to Help & Support when no address is set', () => {
    const paragraphs = privacyContactParagraphs({ email: '  ' });
    expect(paragraphs).toContain(PRIVACY_CONTACT_FALLBACK);
    expect(paragraphs.join(' ')).not.toContain('Email:');
  });
});
