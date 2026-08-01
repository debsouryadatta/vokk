/**
 * An error caused by what the caller asked for — a missing project, a media
 * file outside the library, an impossible time range. The message is written
 * for the person using VOKK, and the API returns it as a 400 rather than
 * logging it as a server fault.
 */
/** An expected user-facing failure that maps to a 4xx response. */
export class VokkUserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VokkUserError";
  }
}
