import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { railwayOperations } from '@inixiative/infra/railway';
import { verifyRailwayServiceGitHubSource } from '../verifyRailwayServiceGitHubSource';

afterEach(() => mock.restore());
const repo = 'inixiative/template';
const branch = 'main';
const trigger = { id: 'trigger', repository: repo, branch, provider: 'github' };
const page = (nodes: Array<typeof trigger>) => ({
  nodes,
  pageInfo: { hasNextPage: false, endCursor: null },
});
const answer = (
  change: {
    projectId?: string;
    sourceRepo?: string;
    sourceImage?: string;
    triggers?: Array<typeof trigger>;
  } = {},
) => {
  const { projectId, sourceRepo, sourceImage, triggers } = {
    projectId: 'project',
    sourceRepo: repo,
    sourceImage: undefined,
    triggers: [trigger],
    ...change,
  };
  spyOn(railwayOperations, 'services.read').mockResolvedValue({ projectId });
  spyOn(railwayOperations, 'serviceInstances.read').mockResolvedValue({
    latestDeployment: null,
    domains: [],
    sourceRepo,
    sourceImage,
    preDeployCommand: [],
  });
  return spyOn(railwayOperations, 'deploymentTriggers.list').mockResolvedValue(page(triggers));
};
const verify = () =>
  verifyRailwayServiceGitHubSource({
    projectId: 'project',
    serviceId: 'service',
    environmentId: 'environment',
    repo,
    branch,
  });

test('a single trigger on the selected repository and branch is a verified source', async () => {
  const list = answer();
  expect(await verify()).toBe(true);
  expect(list.mock.calls[0]?.[1]).toMatchObject({
    projectId: 'project',
    serviceId: 'service',
    environmentId: 'environment',
  });
});

test('an unconnected or partly connected matching source can finish connecting', async () => {
  for (const sourceRepo of [undefined, repo]) {
    answer({ sourceRepo, triggers: [] });
    expect(await verify()).toBe(false);
    mock.restore();
  }
});

test('wrong project, repository, branch, provider, an image or several triggers are refused', async () => {
  for (const change of [
    { projectId: 'other' },
    { sourceRepo: 'other/repo' },
    { triggers: [{ ...trigger, branch: 'release' }] },
    { triggers: [{ ...trigger, repository: 'other/repo' }] },
    { triggers: [trigger, trigger] },
    { triggers: [{ ...trigger, provider: 'other' }] },
    { sourceImage: 'some-image' },
    { sourceRepo: undefined },
  ]) {
    answer(change);
    await expect(verify()).rejects.toThrow('Railway');
    mock.restore();
  }
});
