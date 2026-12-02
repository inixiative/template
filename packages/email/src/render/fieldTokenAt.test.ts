import { describe, expect, it } from 'bun:test';
import { fieldTokenAt } from '@template/email/render/fieldTokenAt';

describe('fieldTokenAt', () => {
  it('reads a substitution or datetime token at the position, with the renderer grammar', () => {
    expect(fieldTokenAt('Hi {{recipient.firstName}}!', 3)).toEqual({
      expr: 'recipient.firstName',
      length: 23,
    });
    expect(fieldTokenAt('{{datetime data.mission.endsAt tz=UTC}}')).toEqual({
      expr: 'datetime data.mission.endsAt tz=UTC',
      length: 39,
    });
  });

  it('reads nothing that is not a field token', () => {
    expect(fieldTokenAt('Hi {{recipient.firstName}}', 0)).toBeNull();
    expect(fieldTokenAt('{{#if rule={}}}')).toBeNull();
    expect(fieldTokenAt('{{else}}')).toBeNull();
    expect(fieldTokenAt('{{ Recipient }}')).toBeNull();
    expect(fieldTokenAt('{{recipient}}')).toBeNull();
    expect(fieldTokenAt('{{datetime foo tz=UTC}}')).toBeNull();
    expect(fieldTokenAt('{{datetime foo}}')).toBeNull();
  });
});
