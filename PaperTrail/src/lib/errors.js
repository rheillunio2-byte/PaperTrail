// One error type for every network/service failure so the UI can render consistent messages.
export class ServiceError extends Error {
  constructor(message, { code = 'unknown', status = null, provider = null, cause } = {}) {
    super(message); this.name = 'ServiceError'; this.code = code; this.status = status; this.provider = provider; if (cause) this.cause = cause;
  }
}
export const userMessage = (e) => {
  if (!(e instanceof ServiceError)) return 'Something went wrong. Please try again.';
  switch (e.code) {
    case 'network': return 'Could not reach the service. Check your connection and try again.';
    case 'timeout': return 'The service took too long to respond. Try again in a moment.';
    case 'rate_limited': return 'The service is rate-limiting requests. Wait a moment and retry.';
    case 'not_found': return 'No matching record was found.';
    case 'unauthorized': return 'Your session has expired. Please sign in again.';
    case 'bad_input': return e.message;
    case 'not_configured': return e.message;
    default: return e.message || 'Something went wrong. Please try again.';
  }
};
