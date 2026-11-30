import { fetchAllApiPages } from '@inixiative/api-client/http/pagination';
import {
  type PlanetScaleOrganization,
  planetscaleOperations,
  planetscalePagination,
} from '@inixiative/infra';
import { planetscaleCliClient } from './planetscaleCliClient';

export const fetchPlanetScaleOrganizations = () =>
  fetchAllApiPages<{ data: PlanetScaleOrganization[] }, PlanetScaleOrganization>(
    planetscalePagination,
    {
      fetchPage: (page) => planetscaleOperations['organizations.list'](planetscaleCliClient, page),
    },
  );
