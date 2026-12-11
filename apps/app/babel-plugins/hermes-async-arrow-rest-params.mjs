/**
 * Hermes 260318099.0.4 (React Native 0.88) cannot compile an async arrow function with a rest
 * parameter, such as `async (...[input, options = {}]) => {}` in @orpc/client, and
 * babel-preset-expo 58.0.18 dropped the transform that rewrote them. This plugin turns
 * `async (a, ...[b]) => body` into `(...args) => (async ([a, ...[b]]) => body)(args)`: the sync
 * wrapper only collects the arguments, so defaults still resolve in the parameter scope and a
 * failure while binding them rejects the returned promise. Remove it once Hermes compiles the
 * syntax again: https://github.com/expo/expo/issues/51842
 */
export default function hermesAsyncArrowRestParams({ types: t }) {
  return {
    name: "hermes-async-arrow-rest-params",
    visitor: {
      ArrowFunctionExpression(path) {
        const { node } = path;

        if (
          !node.async ||
          !node.params.some((param) => t.isRestElement(param))
        ) {
          return;
        }

        const args = path.scope.generateUidIdentifier("args");

        const inner = t.arrowFunctionExpression(
          [t.arrayPattern(node.params)],
          node.body,
          true
        );

        node.async = false;
        node.params = [t.restElement(t.cloneNode(args))];
        node.body = t.callExpression(inner, [t.cloneNode(args)]);
      },
    },
  };
}
