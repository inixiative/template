import { describe, expect, it } from 'bun:test';
import { isLocalDatabaseUrl } from '../db/requireLocalDatabase';

describe('isLocalDatabaseUrl', () => {
  it.each([
    'postgresql://u:p@localhost:5432/app',
    'postgresql://u:p@127.0.0.1/app',
    'postgresql://u:p@[::1]:5432/app?schema=public',
    'postgres://u:p@host.docker.internal:5432/app',
  ])('accepts %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(true);
  });

  it.each([
    'postgresql://u:p@db.example.com/app',
    'postgresql://u:p@localhost.example.com/app',
    'postgresql://u:p@db.example.com/app?application_name=dev@localhost:5432',
    'postgresql://localhost:5432@db.example.com/app',
    'postgresql://u:p@localhost/app?host=db.example.com',
    'postgresql://u:p@localhost,db.example.com/app',
    'not a url',
    '',
    undefined,
  ])('refuses %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
  });
});
