type Result = Promise<{ error: object | null }>;
type Auth = { signOut: (o: { scope: "others" }) => Result; passkey: { delete: (o: { passkeyId: string }) => Result } };

/** Supabase deletes only the key: a session it opened (say, on a stolen laptop) would keep the admin open.
 *  So the other devices are signed out first; if that fails, the key stays listed and can be tried again. */
export async function removePasskey(auth: Auth, passkeyId: string): Result {
  const { error } = await auth.signOut({ scope: "others" });
  if (error) return { error };
  return { error: (await auth.passkey.delete({ passkeyId })).error };
}
