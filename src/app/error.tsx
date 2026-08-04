'use client' // Error boundaries must be Client Components

import { useEffect } from 'react'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="route-status route-status--error" role="alert">
      <h2 className="route-status__title">Something went wrong</h2>
      <p className="route-status__message">
        Prompt Builder could not render this page. Your prompts are stored on the server and are
        unaffected.
      </p>
      {/* The digest is the only handle on the server-side stack trace, so surface it */}
      {error.digest && <p className="route-status__detail">Reference: {error.digest}</p>}
      <button className="route-status__action" onClick={() => reset()}>
        Try again
      </button>
    </div>
  )
}
