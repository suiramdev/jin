/**
 * A sorted copy of `values`, stable: equal values keep their order. It stands in for
 * `Array#toSorted`, which Hermes lacks.
 */
export const sorted = <Value>(
  values: readonly Value[],
  compare: (a: Value, b: Value) => number
) => {
  const indexed = values.map((value, index) => ({ value, index }));

  indexed.sort((a, b) => compare(a.value, b.value) || a.index - b.index);

  return indexed.map(({ value }) => value);
};
