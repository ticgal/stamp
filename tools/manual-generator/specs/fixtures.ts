/**
 * tools/manual-generator/specs/fixtures.ts
 *
 * The demo values every spec imports. Every value is a fixed literal: anything derived from
 * the clock or a random source changes the screenshots on each run.
 *
 * Stamp keeps no records of its own, so the golden fixture is just a GLPI with Stamp
 * installed and activated (settings at their install defaults, which means disabled) plus
 * the manual_en documentation user. Each chapter then sets the settings it needs through the
 * Stamp tab itself, which is also what its prose tells the reader to do.
 */
export const DEMO = {
  /** GLPI's own root entity, as installed: shown by the {entity} placeholder. */
  entity: 'Root entity',
  /** The documentation user's login, shown by the {username} placeholder. */
  username: 'manual_en',
  custom: {
    text: 'Training - {entity} - {username}',
    /** Resulting banner text once the placeholders are replaced. */
    resolved: 'Training - Root entity - manual_en',
    color: '#6f42c1',
  },
  watermark: {
    text: 'Training',
    opacity: '30',
    size: '60',
    rotation: '30',
  },
} as const;
