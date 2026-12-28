import { describe, expect, it } from 'bun:test';
import {
  ancestorOwnerColumnArms,
  ancestorOwnerColumnMappings,
  fkColumnsHeldOnAxis,
  ownerAxisField,
} from '@template/db/registries/ancestorOwnerColumns';
import {
  PolymorphismRegistry,
  partyFkColumns,
  polymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { polymorphicFkColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import { type ModelName, toModelName } from '@template/db/utils/modelNames';

const axesWithAncestorOwnerColumns = Object.keys(PolymorphismRegistry)
  .map(toModelName)
  .flatMap((model) =>
    (polymorphismConfigForModel(model)?.axes ?? [])
      .filter((axis) => ancestorOwnerColumnArms(axis).length > 0)
      .map((axis) => ({ model, axis, arms: ancestorOwnerColumnArms(axis) })),
  );

describe('a row filed under an owned record receives its ancestor owner columns (Aron, 2026-11-19)', () => {
  it('both Inquiry sides opt in via injectAncestorOwnerColumns and every ownerModel axis injects its owned arms', () => {
    expect(polymorphicAxis('Inquiry', 'sourceModel').injectAncestorOwnerColumns).toBe(true);
    expect(polymorphicAxis('Inquiry', 'targetModel').injectAncestorOwnerColumns).toBe(true);
    expect(ancestorOwnerColumnArms(polymorphicAxis('Token', ownerAxisField))).toEqual([
      'Integration',
    ]);
    expect(ancestorOwnerColumnArms(polymorphicAxis('Inquiry', 'sourceModel'))).toEqual([
      'Integration',
      'Token',
      'Project',
    ]);
    expect(ancestorOwnerColumnArms(polymorphicAxis('Inquiry', 'targetModel'))).toEqual([
      'Integration',
      'Token',
      'Project',
    ]);
  });

  it('every ancestor-owner arm maps every column of its target owner axis and has a lookup id column', () => {
    for (const { model, axis, arms } of axesWithAncestorOwnerColumns) {
      for (const value of arms) {
        expect(polymorphicFkColumn(model, axis.field, value)).toBeTruthy();
        const mappings = ancestorOwnerColumnMappings(model, axis, value);
        const mappedFromColumns = new Set(mappings.map(({ fromColumn }) => fromColumn));
        const requiredFromColumns = partyFkColumns(polymorphicAxis(value, ownerAxisField));
        expect([...mappedFromColumns].sort()).toEqual([...requiredFromColumns].sort());
        expect(fkColumnsHeldOnAxis(model, axis, value).length).toBeGreaterThan(0);
      }
    }
  });

  it('throws when a destination axis is missing an owner kind of an injected ancestor model', () => {
    const targetAxis = polymorphicAxis('Inquiry', 'targetModel');
    const { Integration: _dropped, ...fkMapWithoutIntegration } = targetAxis.fkMap;
    expect(() =>
      ancestorOwnerColumnMappings(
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
          return [model, ownerAxis ? ancestorOwnerColumnArms(ownerAxis) : []];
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
