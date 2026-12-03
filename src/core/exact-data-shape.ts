/** Exact data-only records and bounded dense arrays; no recursive alias restriction. */
export function hasExactDataKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  if ((prototype !== Object.prototype && prototype !== null) ||
      Reflect.ownKeys(value).length !== keys.length) return false;
  return keys.every(key => {
    const property = Object.getOwnPropertyDescriptor(value, key);
    return property?.enumerable === true && Object.hasOwn(property, 'value');
  });
}

export function isDenseDataArray(value: unknown, maxItems: number): value is readonly unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
      value.length > maxItems || Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) {
    const property = Object.getOwnPropertyDescriptor(value, i);
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) return false;
  }
  return true;
}
