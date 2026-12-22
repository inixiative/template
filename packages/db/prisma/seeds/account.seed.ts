/**
 * @atlas
 * @kind seed
 * @partOf infrastructure:seed
 * @uses none
 */
import { hashPassword } from 'better-auth/crypto';
import type { Account } from '../../src/generated/client/client';
import type { SeedFile } from '../seed';

export const PRIME_USER_PASSWORD = 'asd123!';
const HASHED_PASSWORD = await hashPassword(PRIME_USER_PASSWORD);

export const accountSeeds: SeedFile<Account> = {
  model: 'account',
  updateOmitFields: ['createdAt'],
  records: [
    {
      id: '01936d42-8c4a-7000-8000-000000000011',
      userId: '01936d42-8c4a-7000-8000-000000000001',
      accountId: '01936d42-8c4a-7000-8000-000000000001',
      providerId: 'credential',
      password: HASHED_PASSWORD,
      prime: true,
    },
    {
      id: '01936d42-8c4a-7000-8000-000000000012',
      userId: '01936d42-8c4a-7000-8000-000000000002',
      accountId: '01936d42-8c4a-7000-8000-000000000002',
      providerId: 'credential',
      password: HASHED_PASSWORD,
      prime: true,
    },
    {
      id: '01936d42-8c4a-7000-8000-000000000013',
      userId: '01936d42-8c4a-7000-8000-000000000003',
      accountId: '01936d42-8c4a-7000-8000-000000000003',
      providerId: 'credential',
      password: HASHED_PASSWORD,
      prime: true,
    },
  ],
};
