/**
 * Route-level loading state.
 *
 * Matches the app's dark chrome so the first paint is not a flash of unstyled
 * "loading..." text on white.
 */
export default function Loading() {
  return (
    <div className="route-status" role="status" aria-live="polite">
      <div className="route-status__spinner" aria-hidden="true" />
      <p className="route-status__message">Loading Prompt Builder…</p>
    </div>
  );
}
