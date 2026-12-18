/** An error whose message is meant for the person running the CLI: printed without a stack trace. */
export class UserError extends Error {
  override name = 'UserError'
}
