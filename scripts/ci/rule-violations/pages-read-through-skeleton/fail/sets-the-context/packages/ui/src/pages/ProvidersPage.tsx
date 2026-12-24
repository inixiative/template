import { SkeletonContext } from '@template/ui/components/primitives/SkeletonContext';

export const ProvidersPage = () => (
  <SkeletonContext value={false}>
    <ProviderTiles />
  </SkeletonContext>
);
