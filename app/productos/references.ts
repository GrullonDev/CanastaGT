import type { ReferencePrice } from "../../lib/storefront.ts";

export function latestReference(matches: ReferencePrice[]): ReferencePrice | undefined {
  let latest: ReferencePrice | undefined;
  let tied = false;
  for (const item of matches) {
    if (!latest || item.from > latest.from) {
      latest = item;
      tied = false;
    } else if (item.from === latest.from) {
      tied = true;
    }
  }
  return tied ? undefined : latest;
}

export function referenceFor(
  references: ReferencePrice[], name: string, presentation: string, store: string,
): ReferencePrice | undefined {
  const matches = references.filter(item =>
    item.store === store && `${item.name} ${item.brand}` === name &&
    `${item.size} ${item.unit}` === presentation,
  );
  return latestReference(matches);
}
