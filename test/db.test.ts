import { describe, expect, it } from 'vitest';
import { isDatabaseUnavailable } from '../src/db';

function withCode(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

describe('isDatabaseUnavailable', () => {
  it.each([
    withCode('connect ECONNREFUSED', 'ECONNREFUSED'),
    withCode('getaddrinfo ENOTFOUND postgres', 'ENOTFOUND'),
    withCode('terminating connection due to administrator command', '57P01'),
    withCode('the database system is starting up', '57P03'),
    withCode('connection failure', '08006'),
    new Error('Connection terminated unexpectedly'),
    new Error('timeout exceeded when trying to connect'),
  ])('treats "%s" as unavailable', (err) => {
    expect(isDatabaseUnavailable(err)).toBe(true);
  });

  it.each([
    withCode('duplicate key value violates unique constraint', '23505'),
    withCode('syntax error at or near "SELEC"', '42601'),
    new Error('Generated code 100000 already exists'),
    'not an error',
    undefined,
  ])('treats %s as a real bug', (err) => {
    expect(isDatabaseUnavailable(err)).toBe(false);
  });
});
