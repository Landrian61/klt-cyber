import { z } from 'zod';
import {
  HOME_CORE_VALUES_MAX,
  HOME_CORE_VALUE_LINE_MAX,
  HOME_CORE_VALUE_TITLE_MAX,
  HOME_TEAM_LEADER_NAME_MAX,
  HOME_VISION_MAX,
  HOME_WELCOME_MESSAGE_MAX,
} from '../constants/homeContent';

/**
 * Home content validators (spec 0029, AC-7, AC-8, AC-10). The portal runs
 * them before a save and Convex runs them again inside the mutation, so the
 * two reject with the same words. Each returns the cleaned value Convex
 * stores: trimmed text, and an absent value for anything left empty.
 *
 * Each section is all or nothing. A welcome needs both a name and a message
 * (a photo is optional); a vision section needs the statement (values are
 * optional). An entirely empty section is valid and means "not set", which
 * hides that card on Home (AC-11).
 */

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `The ${label} can be at most ${max} characters.`)
    .optional()
    .transform((value) => (value ? value : undefined));

export const coreValueSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Give each core value a title.')
    .max(HOME_CORE_VALUE_TITLE_MAX, `A core value's title can be at most ${HOME_CORE_VALUE_TITLE_MAX} characters.`),
  line: optionalText("core value's line", HOME_CORE_VALUE_LINE_MAX),
});
export type CoreValue = z.output<typeof coreValueSchema>;

export const homeWelcomeSchema = z
  .object({
    teamLeaderName: optionalText("Team Leader's name", HOME_TEAM_LEADER_NAME_MAX),
    welcomeMessage: optionalText('welcome message', HOME_WELCOME_MESSAGE_MAX),
    teamLeaderPhotoKey: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value : undefined)),
  })
  .superRefine((value, ctx) => {
    const anything = value.teamLeaderName || value.welcomeMessage || value.teamLeaderPhotoKey;
    if (!anything) return;
    if (!value.teamLeaderName) {
      ctx.addIssue({ code: 'custom', path: ['teamLeaderName'], message: "Enter the Team Leader's name." });
    }
    if (!value.welcomeMessage) {
      ctx.addIssue({ code: 'custom', path: ['welcomeMessage'], message: 'Enter the welcome message.' });
    }
  });
export type HomeWelcomeInput = z.input<typeof homeWelcomeSchema>;

export const homeVisionSchema = z
  .object({
    vision: optionalText('vision', HOME_VISION_MAX),
    coreValues: z
      .array(coreValueSchema)
      .max(HOME_CORE_VALUES_MAX, `List at most ${HOME_CORE_VALUES_MAX} core values.`)
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (value.coreValues.length > 0 && !value.vision) {
      ctx.addIssue({ code: 'custom', path: ['vision'], message: 'Enter the vision before adding core values.' });
    }
    const seen = new Set<string>();
    value.coreValues.forEach((entry, index) => {
      const key = entry.title.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['coreValues', index, 'title'],
          message: 'Each core value needs its own title.',
        });
      }
      seen.add(key);
    });
  });
export type HomeVisionInput = z.input<typeof homeVisionSchema>;

export const homeContentSchema = z.object({
  welcome: homeWelcomeSchema,
  vision: homeVisionSchema,
});
export type HomeContentInput = z.input<typeof homeContentSchema>;
export type HomeContentValue = z.output<typeof homeContentSchema>;
