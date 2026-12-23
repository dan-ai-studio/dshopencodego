/**
 * The result codec every Remote descriptor shares.
 *
 * Both released and source DSH builds accept this shape: a strict codec whose
 * schema and factory parse the same payload. One definition keeps the five
 * Remote contracts from drifting apart in how they wrap a validator.
 *
 * @module @dan-ai-studio/dshopencodego/remote-codec
 */

/** A descriptor's result codec, as the Typert protocol consumes it. */
export interface RemoteResultCodec {
  readonly mode: 'strict'
  readonly typeSymbol: string
  readonly schema: { parse: (value: unknown) => unknown }
  readonly create: () => { parse: (value: unknown) => unknown }
}

/**
 * Build one result codec.
 * @param typeSymbol - the fully qualified type this payload carries.
 * @param parse - the validator for that payload.
 * @returns the codec descriptor.
 */
export function remoteCodec(typeSymbol: string, parse: (value: unknown) => unknown): RemoteResultCodec {
  return {
    mode: 'strict',
    typeSymbol,
    schema: { parse },
    create: () => ({ parse }),
  }
}
