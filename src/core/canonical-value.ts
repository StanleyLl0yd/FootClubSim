/** Deep equality of JSON-compatible canonical values without losing undefined fields or array holes. */
export function sameCanonicalValue(expected: unknown, actual: unknown): boolean {
  if (expected === actual) return true;
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual) ||
        expected.length !== actual.length) return false;
    for (let i = 0; i < expected.length; i++) {
      if (!Object.hasOwn(expected, i) || !Object.hasOwn(actual, i) ||
          !sameCanonicalValue(expected[i], actual[i])) return false;
    }
    return true;
  }
  if (expected === null || actual === null ||
      typeof expected !== 'object' || typeof actual !== 'object') return false;
  const left = expected as Record<string, unknown>;
  const right = actual as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && sameCanonicalValue(left[key], right[key]));
}

/** Compare canonical data values without reading accessors on either side.
 * Shared references are allowed; identity is not evidence of validity.
 * This boundary check is not a sandbox for hostile Proxy traps.
 */
export function sameCanonicalDataValue(
  expected: unknown, actual: unknown, requireKeyOrder = false,
): boolean {
  function compare(left: unknown, right: unknown): boolean {
    if (left === null || typeof left !== 'object') return left === right;
    if (right === null || typeof right !== 'object') return false;
    const array = Array.isArray(left);
    if (array !== Array.isArray(right)) return false;
    for (const value of [left, right]) {
      const prototype: unknown = Object.getPrototypeOf(value);
      if (array ? prototype !== Array.prototype :
          prototype !== Object.prototype && prototype !== null) return false;
    }
    const keys = Object.keys(left);
    if (requireKeyOrder && Object.keys(right).some((key, index) => key !== keys[index])) return false;
    if (array && (keys.length !== (left as unknown[]).length ||
        (left as unknown[]).length !== (right as unknown[]).length)) return false;
    const keyCount = keys.length + (array ? 1 : 0);
    if (Reflect.ownKeys(left).length !== keyCount ||
        Reflect.ownKeys(right).length !== keyCount) return false;
    for (const key of keys) {
      const expectedField = Object.getOwnPropertyDescriptor(left, key);
      const actualField = Object.getOwnPropertyDescriptor(right, key);
      if (!expectedField?.enumerable || !Object.hasOwn(expectedField, 'value') ||
          !actualField?.enumerable || !Object.hasOwn(actualField, 'value') ||
          !compare(expectedField.value, actualField.value)) return false;
    }
    return true;
  }
  try {
    return compare(expected, actual);
  } catch {
    return false;
  }
}
