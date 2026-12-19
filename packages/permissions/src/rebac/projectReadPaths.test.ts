import { describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import type { Admission } from '@inixiative/permissions';
import { ActorModel, createPermissions } from '@template/permissions/client';
import { entitlementEntriesOfHolder } from '@template/permissions/entitlementRows';
import { recordAdmissions } from '@template/permissions/rebac/check';
import {
  hasUnrestrictedReadPath,
  projectReadPaths,
} from '@template/permissions/rebac/projectReadPaths';
import { documentsLens } from '@template/permissions/test/documentsLens';

const base = documentsLens();
const row = { id: 'one', title: 'one', body: 'body', public: true, meta: 'private' };
const lens = (root: unknown, resource = 'Document') => ({ resource, lens: { root } });
const grants = new Map<string, { resource: string; lens: unknown }>([
  ['title', lens({ picks: ['id', 'title'] })],
  [
    'body',
    lens({
      picks: ['id', 'body'],
      where: { field: 'public', operator: Operator.equals, value: true },
    }),
  ],
  ['titleAndMeta', lens({ picks: ['id', 'title', 'meta'] })],
  ['owner', { resource: 'Organization', lens: null }],
  ['foreign', lens({ picks: ['id'] }, 'Organization')],
  ['bad', { resource: 'Document', lens: 'junk' }],
  ['ignoredKey', lens({ pick: ['id'] })],
  ['nullPicks', lens({ picks: null })],
  ['badPick', lens({ picks: ['id', 'missingColumn'] })],
]);
const project = (paths: Admission[]) =>
  projectReadPaths(base, [{ row, record: row, paths }], grants);

describe('a read through every admitted path', () => {
  it('merges independent admissions only for the rows each lens admits and keeps source order', () => {
    const both = [[['title']], [['body']]];
    const reads = [
      { row, paths: both },
      { row: { ...row, id: 'two' }, paths: [[['body']]] },
      { row: { ...row, id: 'three', public: false }, paths: both },
      { row: { ...row, id: 'four', public: false }, paths: [[['body']]] },
    ];
    expect(
      projectReadPaths(
        base,
        reads.map((read) => ({ ...read, record: read.row })),
        grants,
      ),
    ).toEqual([
      { id: 'one', title: 'one', body: 'body' },
      { id: 'two', body: 'body' },
      { id: 'three', title: 'one' },
    ]);
  });

  it('intersects the layers and branches of one admission, including a shared downstream grant', () => {
    expect(project([[['titleAndMeta', 'title']]])).toEqual([{ id: 'one', title: 'one' }]);
    expect(
      project([
        [
          ['titleAndMeta', 'body'],
          ['titleAndMeta', 'title'],
        ],
      ]),
    ).toEqual([{ id: 'one' }]);
    expect(
      project([
        [
          ['titleAndMeta', 'title'],
          ['titleAndMeta', 'body'],
        ],
      ]),
    ).toEqual([{ id: 'one' }]);
  });

  it('uses hydrated relations for a clamp without returning hydrated fields absent from the route', () => {
    const layers = new Map([
      [
        'author',
        lens({
          picks: ['id', 'title', 'meta'],
          where: { field: 'author.public', operator: Operator.equals, value: true },
          relations: { author: {} },
        }),
      ],
    ]);
    const paths = [[['author']]];
    const reads = [true, false].map((visible, index) => {
      const source = { id: String(index), title: 'public title' };
      return {
        row: source,
        record: { ...source, meta: 'secret', author: { id: 'u', public: visible } },
        paths,
      };
    });
    expect(projectReadPaths(base, reads, layers)).toEqual([{ id: '0', title: 'public title' }]);
  });

  it('intersects nested fields and list members by ID, and a hidden to-one stays null', () => {
    const where = { field: 'public', operator: Operator.equals, value: true };
    const layers = new Map([
      ['left', lens({ picks: ['id'], relations: { author: {}, items: { picks: ['id', 's'] } } })],
      [
        'right',
        lens({
          picks: ['id'],
          relations: { author: { where }, items: { picks: ['id', 't'], where } },
        }),
      ],
    ]);
    const source = {
      id: 'd',
      author: { id: 'u', public: false },
      items: [
        { id: 1, s: 'S', t: 'T', public: false },
        { id: 2, s: 's', t: 't', public: true },
      ],
    };
    const paths = [[['left'], ['right']]];
    expect(projectReadPaths(base, [{ row: source, record: source, paths }], layers)).toEqual([
      { id: 'd', author: null, items: [{ id: 2 }] },
    ]);
  });

  it('requires one whole unrestricted path and distinguishes a direct grant from no grant', () => {
    expect(project([])).toEqual([]);
    expect(project([[], [['foreign']]])).toEqual([row]);
    expect(project([[['owner']]])).toEqual([row]);
    expect(project([[['owner'], ['title']]])).toEqual([{ id: 'one', title: 'one' }]);
    expect(hasUnrestrictedReadPath([[['owner'], ['title']]], grants)).toBe(false);
    expect(hasUnrestrictedReadPath([[['owner']], [['title']]], grants)).toBe(true);
  });

  it('never widens a missing, unreferenced, malformed or foreign narrowed path', () => {
    for (const id of [null, 'unknown', 'bad', 'ignoredKey', 'nullPicks', 'badPick', 'foreign']) {
      const paths = [[['owner', id]]];
      expect(hasUnrestrictedReadPath(paths, grants)).toBe(false);
      expect(project(paths)).toEqual([]);
      expect(project([...paths, [['title']]])).toEqual([{ id: 'one', title: 'one' }]);
    }
  });

  it('uses the same actor and tenant rules as a normal check', async () => {
    const viewer = createPermissions();
    const organization = {
      id: 'o',
      tenantPermissionRules: {
        'db:Contact': {
          read: { rule: { field: 'label', operator: Operator.equals, value: 'public' } },
        },
      },
    };
    const contact = { id: 'c', ownerModel: 'Organization', organizationId: 'o', organization };
    expect(recordAdmissions(viewer, 'contact', { ...contact, label: 'private' }, 'read')).toEqual(
      [],
    );
    expect(recordAdmissions(viewer, 'contact', { ...contact, label: 'public' }, 'read')).toEqual([
      [],
    ]);
    await viewer.setup({ resource: 'db:Organization', id: 'o', actions: { own: true } });
    expect(recordAdmissions(viewer, 'organization', organization, 'delete')).toEqual([]);
    viewer.setActor({ model: ActorModel.User, record: { id: 'u' } });
    expect(recordAdmissions(viewer, 'organization', organization, 'delete')).toEqual([[]]);
  });

  it('retains the actual holder and grantor row refs when walking via an organization', async () => {
    const owner = createPermissions();
    await owner.setup({ resource: 'db:Organization', id: 'o', actions: { read: true } });
    const grant = (id: string) =>
      entitlementEntriesOfHolder({
        targetEntitlements: [
          {
            id,
            resource: 'Contact',
            sourceModel: 'Organization',
            sourceId: 'o',
            sourcePath: 'organization',
            actions: ['read'],
            lens: { root: { picks: ['id'] } },
          },
        ],
      });
    const member = createPermissions();
    await member.setup(grant('member'), { owner });
    const token = createPermissions();
    await token.setup(grant('token'), { owner: member });
    const contact = {
      id: 'c',
      organization: { id: 'o' },
      organizationId: 'o',
      ownerModel: 'Organization',
    };
    expect(recordAdmissions(owner, 'contact', contact, 'read')).toEqual([[]]);
    expect(recordAdmissions(token, 'contact', contact, 'read')).toEqual([[['token', 'member']]]);
    expect(recordAdmissions(token, 'organization', contact.organization, 'read')).toEqual([]);
  });
});
