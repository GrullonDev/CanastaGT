import type { ReferencePrice } from "../../lib/storefront.ts";

export function referenceFor(
  references: ReferencePrice[], name: string, presentation: string, store: string,
): ReferencePrice | undefined {
  const matches = references.filter(item =>
    item.store === store && `${item.name} ${item.brand}` === name &&
    `${item.size} ${item.unit}` === presentation,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
