import { startSteps } from './start-steps.component';

describe('start steps', () => {
  it('marks the done, current, postponed and pending steps', () => {
    expect(startSteps(3, [2]).map((p) => p.status)).toEqual([
      'done',
      'done',
      'skipped',
      'current',
    ]);
  });

  it('does not show the account step when adding another company', () => {
    const steps = startSteps(1, [], 1);
    expect(steps.map((p) => p.title)).toEqual(['Tu empresa', 'Series', 'Certificado digital']);
    expect(steps[0].status).toBe('current');
  });

  it('when finished, everything not skipped is done', () => {
    expect(startSteps(4, [3]).map((p) => p.status)).toEqual([
      'done',
      'done',
      'done',
      'skipped',
    ]);
  });
});
