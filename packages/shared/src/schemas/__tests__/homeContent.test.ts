import { describe, expect, it } from 'vitest';
import { homeContentSchema, homeVisionSchema, homeWelcomeSchema } from '../homeContent';

// Spec 0029, AC-7
describe('homeWelcomeSchema', () => {
  it('trims and keeps a full welcome', () => {
    expect(
      homeWelcomeSchema.parse({
        teamLeaderName: '  Pastor Okello ',
        welcomeMessage: ' Welcome home. ',
        teamLeaderPhotoKey: 'home/leader.jpg',
      }),
    ).toEqual({ teamLeaderName: 'Pastor Okello', welcomeMessage: 'Welcome home.', teamLeaderPhotoKey: 'home/leader.jpg' });
  });

  it('treats an entirely empty welcome as not set', () => {
    expect(homeWelcomeSchema.parse({ teamLeaderName: ' ', welcomeMessage: '', teamLeaderPhotoKey: '' })).toEqual({
      teamLeaderName: undefined,
      welcomeMessage: undefined,
      teamLeaderPhotoKey: undefined,
    });
  });

  it('accepts a welcome with no photo', () => {
    expect(homeWelcomeSchema.safeParse({ teamLeaderName: 'Okello', welcomeMessage: 'Hi' }).success).toBe(true);
  });

  it.each([
    { teamLeaderName: 'Okello' },
    { welcomeMessage: 'Welcome' },
    { teamLeaderPhotoKey: 'home/leader.jpg' },
    { teamLeaderName: 'x'.repeat(81), welcomeMessage: 'Welcome' },
    { teamLeaderName: 'Okello', welcomeMessage: 'x'.repeat(1501) },
  ])('rejects a half or oversized welcome %o', (input) => {
    expect(homeWelcomeSchema.safeParse(input).success).toBe(false);
  });

  it('takes the limits exactly', () => {
    expect(
      homeWelcomeSchema.safeParse({ teamLeaderName: 'x'.repeat(80), welcomeMessage: 'y'.repeat(1500) }).success,
    ).toBe(true);
  });
});

// AC-8
describe('homeVisionSchema', () => {
  const values = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Value ${i + 1}`, line: '' }));

  it('keeps the order and drops an empty line', () => {
    expect(
      homeVisionSchema.parse({
        vision: ' Raising a kingdom generation ',
        coreValues: [
          { title: ' Prayer ', line: ' We begin on our knees ' },
          { title: 'Excellence', line: '' },
        ],
      }),
    ).toEqual({
      vision: 'Raising a kingdom generation',
      coreValues: [
        { title: 'Prayer', line: 'We begin on our knees' },
        { title: 'Excellence', line: undefined },
      ],
    });
  });

  it('treats no vision and no values as not set', () => {
    expect(homeVisionSchema.parse({ vision: '' })).toEqual({ vision: undefined, coreValues: [] });
  });

  it('takes twelve values and refuses a thirteenth', () => {
    expect(homeVisionSchema.safeParse({ vision: 'V', coreValues: values(12) }).success).toBe(true);
    expect(homeVisionSchema.safeParse({ vision: 'V', coreValues: values(13) }).success).toBe(false);
  });

  it.each([
    { vision: 'x'.repeat(601) },
    { vision: '', coreValues: [{ title: 'Prayer' }] },
    { vision: 'V', coreValues: [{ title: '' }] },
    { vision: 'V', coreValues: [{ title: 'x'.repeat(61) }] },
    { vision: 'V', coreValues: [{ title: 'Prayer', line: 'x'.repeat(201) }] },
    { vision: 'V', coreValues: [{ title: 'Prayer' }, { title: 'prayer' }] },
  ])('rejects %o', (input) => {
    expect(homeVisionSchema.safeParse(input).success).toBe(false);
  });
});

describe('homeContentSchema', () => {
  it('validates both sections together', () => {
    const result = homeContentSchema.safeParse({
      welcome: { teamLeaderName: 'Okello', welcomeMessage: 'Welcome' },
      vision: { vision: 'V', coreValues: [{ title: 'Prayer' }] },
    });
    expect(result.success).toBe(true);
  });
});
