import { describe, expect, it } from 'bun:test';
import { readFieldToken } from '@template/email/render/readFieldToken';

describe('readFieldToken', () => {
  it('reads a substitution or datetime token at the position, with the renderer grammar', () => {
    expect(readFieldToken('Hi {{recipient.firstName}}!', 3)).toEqual({
      expr: 'recipient.firstName',
      length: 23,
    });
    expect(readFieldToken('{{datetime data.mission.endsAt tz=UTC}}')).toEqual({
      expr: 'datetime data.mission.endsAt tz=UTC',
      length: 39,
    });
  });

  it('reads nothing that is not a field token', () => {
    expect(readFieldToken('Hi {{recipient.firstName}}', 0)).toBeNull();
    expect(readFieldToken('{{#if rule={}}}')).toBeNull();
    expect(readFieldToken('{{else}}')).toBeNull();
    expect(readFieldToken('{{ Recipient }}')).toBeNull();
    expect(readFieldToken('{{recipient}}')).toBeNull();
    expect(readFieldToken('{{datetime foo tz=UTC}}')).toBeNull();
    expect(readFieldToken('{{datetime foo}}')).toBeNull();
  });
});
