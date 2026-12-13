export type Store = {
  id: number;
  name: string;
};

export type Product = {
  id: string;
  storeId: number;
  name: string;
  brand: string | null;
  category: string;
  presentation: string;
  priceCents: number;
  observedOn: string;
};

export type CatalogoResponse = {
  stores: Store[];
  products: Product[];
};

export type NuevoProductoInput = {
  storeId: string;
  name: string;
  brand: string;
  category: string;
  presentation: string;
  price: string;
  observedOn: string;
};

export type NuevoProductoPayload = {
  storeId: number;
  name: string;
  brand: string | null;
  category: string;
  presentation: string;
  price: string;
  observedOn: string;
};

export type ApiErrorResponse = {
  error?: string;
  fields?: Record<string, string>;
};
