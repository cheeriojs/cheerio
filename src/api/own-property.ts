/**
 * Assign `value` to `key` on `target`. If `key` is `__proto__` and `target`
 * has no own property of that name, define one instead, with the attributes
 * that assigning a new key gives it.
 *
 * @param target - Object to write to.
 * @param key - Name of the property.
 * @param value - Value of the property.
 */
export function setOwnValue<T>(
  target: Record<string, T>,
  key: string,
  value: T,
): void {
  if (key === '__proto__' && !Object.hasOwn(target, key)) {
    // A plain write to `__proto__` would set the prototype.
    Object.defineProperty(target, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  } else {
    target[key] = value;
  }
}
