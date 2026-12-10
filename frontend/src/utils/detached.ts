/**
 * Runs a call whose result is not waited for — a react-router `navigate(...)` (which returns a promise
 * in v7 data routers and nothing otherwise), a query invalidation, or an async handler started from an
 * event — without leaving a promise floating: a rejection is logged rather than surfacing as an
 * unhandled rejection. Anything that is not a promise is ignored.
 *
 * Use it only where nothing needs the outcome. Where the caller must react to a failure (show an error,
 * stop a save), `await` the call inside `try` / `catch` instead.
 */
export const detached = (result: unknown): void => {
  if (result instanceof Promise) {
    result.catch((error: unknown) => {
      console.error(error);
    });
  }
};
