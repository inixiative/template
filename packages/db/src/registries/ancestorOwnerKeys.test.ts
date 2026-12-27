import { describe, expect, it } from 'bun:test';
import {
  ancestorOwnerKeyArms,
  ancestorOwnerKeyMappings,
  keysHeldOnAxis,
  ownerAxisField,
} from '@template/db/registries/ancestorOwnerKeys';
import {
  PolymorphismRegistry,
  partyKeyColumns,
  polymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { polymorphicKeyColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import { type ModelName, toModelName } from '@template/db/utils/modelNames';

const axesWithAncestorOwnerKeys = Object.keys(PolymorphismRegistry)
  .map(toModelName)
  .flatMap((model) =>
    (polymorphismConfigForModel(model)?.axes ?? [])
      .filter((axis) => ancestorOwnerKeyArms(axis).length > 0)
      .map((axis) => ({ model, axis, arms: ancestorOwnerKeyArms(axis) })),
  );

describe('a row filed under an owned record receives its ancestor owner keys (Aron, 2026-11-19)', () => {
  it('both Inquiry sides opt in via injectAncestorOwnerKeys and every ownerModel axis injects its owned arms', () => {
    expect(polymorphicAxis('Inquiry', 'sourceModel').injectAncestorOwnerKeys).toBe(true);
    expect(polymorphicAxis('Inquiry', 'targetModel').injectAncestorOwnerKeys).toBe(true);
    expect(ancestorOwnerKeyArms(polymorphicAxis('Token', ownerAxisField))).toEqual(['Integration']);
    expect(ancestorOwnerKeyArms(polymorphicAxis('Inquiry', 'sourceModel'))).toEqual([
      'Integration',
      'Token',
      'Project',
    ]);
    expect(ancestorOwnerKeyArms(polymorphicAxis('Inquiry', 'targetModel'))).toEqual([
      'Integration',
      'Token',
      'Project',
    ]);
  });

  it('every ancestor-owner arm maps every column of its target owner axis and has a lookup id column', () => {
    for (const { model, axis, arms } of axesWithAncestorOwnerKeys) {
      for (const value of arms) {
        expect(polymorphicKeyColumn(model, axis.field, value)).toBeTruthy();
        const mappings = ancestorOwnerKeyMappings(model, axis, value);
        const mappedFromColumns = new Set(mappings.map(({ fromColumn }) => fromColumn));
        const requiredFromColumns = partyKeyColumns(polymorphicAxis(value, ownerAxisField));
        expect([...mappedFromColumns].sort()).toEqual([...requiredFromColumns].sort());
        expect(keysHeldOnAxis(model, axis, value).length).toBeGreaterThan(0);
      }
    }
  });

  it('throws when a destination axis is missing an owner kind of an injected ancestor model', () => {
    const targetAxis = polymorphicAxis('Inquiry', 'targetModel');
    const { Integration: _dropped, ...fkMapWithoutIntegration } = targetAxis.fkMap;
    expect(() =>
      ancestorOwnerKeyMappings(
        'Inquiry',
        { ...targetAxis, fkMap: fkMapWithoutIntegration },
        'Token',
      ),
    ).toThrow(/missing arm 'Integration'/);
  });

  it('has no cycles in the ancestor-owner injection graph', () => {
    const ownerGraph = new Map<ModelName, ModelName[]>(
      Object.keys(PolymorphismRegistry)
        .map(toModelName)
        .map((model) => {
          const ownerAxis = polymorphismConfigForModel(model)?.axes.find(
            (axis) => axis.field === ownerAxisField,
          );
          return [model, ownerAxis ? ancestorOwnerKeyArms(ownerAxis) : []];
        }),
    );

    const visiting = new Set<ModelName>();
    const visited = new Set<ModelName>();
    const visit = (model: ModelName) => {
      expect(visiting.has(model)).toBe(false);
      if (visited.has(model)) return;
      visiting.add(model);
      for (const next of ownerGraph.get(model) ?? []) visit(next);
      visiting.delete(model);
      visited.add(model);
    };

    for (const model of ownerGraph.keys()) visit(model);
  });
});
