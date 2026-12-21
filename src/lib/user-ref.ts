/**
 * A `userId` field as returned by the API. Mongoose `populate()` yields null
 * when the referenced user has since been deleted, and `typeof null` is
 * 'object', so always read the name through `userRefName`.
 */
export type UserRef = { _id: string; username: string; email: string; role?: string } | string | null;

export function userRefName(ref: UserRef | undefined): string {
  if (!ref) return 'Deleted user';
  if (typeof ref === 'string') return ref;
  return ref.username || 'Unknown user';
}
