/**
 * 🔒 THE MODEL NEVER MOVES A PIECE (G0, 2026-12-06).
 *
 * The chat model had a `play_move` tool and prompts telling it to play the
 * coach's reply. Learn's engine already replied, so the model's "reply" landed
 * on the student's turn: ten refused moves on one App Store phone. And when it
 * only WROTE a move, Learn played the first legal move named in its prose.
 * Every move on a board comes from the student, the book or the engine.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getToolDefinitions, getTool } from '../coach/tools/registry';

describe('the model never moves a piece', () => {
  it('no tool the model is given plays a move', () => {
    const names = getToolDefinitions().map((t) => t.name);
    expect(names).not.toContain('play_move');
    expect(getTool('play_move')).toBeUndefined();
  });

  it('no prompt tells the model to call play_move', () => {
    const prompts = [
      'src/coach/envelope.ts',
      'src/coach/sources/identity.ts',
      'src/services/coachPrompts.ts',
      'src/coach/tools/cerebrum/startWalkthroughForOpening.ts',
    ];
    for (const file of prompts) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/play_move/);
    }
  });

  it('Learn never plays a move read out of the model\'s prose', () => {
    const learn = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    expect(learn).not.toMatch(/recoverCoachMoveFromText/);
  });
});
