import { describe, expect, it } from 'vitest';
import { HOME_WELCOME_PREVIEW_CHARS, isHomePhotoContentType, welcomePreview } from '../homeContent';

// Spec 0029, AC-11
describe('welcomePreview', () => {
  it('keeps a short message whole', () => {
    expect(welcomePreview('  Welcome home.  ')).toEqual({ text: 'Welcome home.', truncated: false });
  });

  it('keeps a message of exactly the limit whole', () => {
    const message = 'x'.repeat(HOME_WELCOME_PREVIEW_CHARS);
    expect(welcomePreview(message)).toEqual({ text: message, truncated: false });
  });

  it('cuts a long message at a space and adds an ellipsis', () => {
    const message = `${'word '.repeat(80)}end.`;
    const { text, truncated } = welcomePreview(message);
    expect(truncated).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(HOME_WELCOME_PREVIEW_CHARS + 1);
    expect(text).not.toMatch(/wor…$/);
  });

  it('cuts a message with no spaces at the limit', () => {
    const { text } = welcomePreview('x'.repeat(400));
    expect(text).toBe(`${'x'.repeat(HOME_WELCOME_PREVIEW_CHARS)}…`);
  });
});

// AC-7
describe('isHomePhotoContentType', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    expect(isHomePhotoContentType(type)).toBe(true);
  });
  it.each(['image/gif', 'image/heic', 'application/pdf', ''])('refuses %s', (type) => {
    expect(isHomePhotoContentType(type)).toBe(false);
  });
});
