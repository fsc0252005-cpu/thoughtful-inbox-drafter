// The app works on one connected Gmail inbox, so only one account may use it:
// the first account to sign in becomes the owner and everyone else is refused.

export async function isAppOwner(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const read = async () => {
    const { data, error } = await supabaseAdmin.from("app_owners").select("user_id").maybeSingle();
    if (error) throw new Error(`Owner lookup failed: ${error.message}`);
    return data?.user_id ?? null;
  };
  const current = await read();
  if (current) return current === userId;
  // First sign-in claims the app. The single-row primary key makes a race lose cleanly.
  const { error } = await supabaseAdmin.from("app_owners").insert({ user_id: userId });
  if (error && error.code !== "23505") throw new Error(`Owner claim failed: ${error.message}`);
  return (await read()) === userId;
}

export async function requireAppOwner(userId: string): Promise<void> {
  if (!(await isAppOwner(userId))) {
    throw new Error("Forbidden: this app belongs to another account");
  }
}
