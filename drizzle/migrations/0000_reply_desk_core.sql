CREATE TABLE public.app_owners (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  user_id uuid NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_owners TO service_role;
ALTER TABLE public.app_owners ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.reply_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  gmail_message_id text NOT NULL,
  gmail_thread_id text NOT NULL,
  from_name text NOT NULL DEFAULT '',
  from_email text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  snippet text NOT NULL DEFAULT '',
  received_at timestamptz,
  body text NOT NULL DEFAULT '',
  tone text NOT NULL DEFAULT 'cordial',
  instructions text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_gmail')),
  gmail_draft_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, gmail_message_id)
);
CREATE INDEX reply_drafts_user_updated_idx ON public.reply_drafts (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reply_drafts TO authenticated;
GRANT ALL ON public.reply_drafts TO service_role;
ALTER TABLE public.reply_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own drafts select" ON public.reply_drafts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own drafts insert" ON public.reply_drafts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own drafts update" ON public.reply_drafts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own drafts delete" ON public.reply_drafts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.writing_preferences (
  user_id uuid PRIMARY KEY,
  default_tone text NOT NULL DEFAULT 'cordial',
  writing_notes text NOT NULL DEFAULT '',
  signature text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.writing_preferences TO authenticated;
GRANT ALL ON public.writing_preferences TO service_role;
ALTER TABLE public.writing_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own preferences select" ON public.writing_preferences FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own preferences insert" ON public.writing_preferences FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own preferences update" ON public.writing_preferences FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own preferences delete" ON public.writing_preferences FOR DELETE TO authenticated USING (user_id = (select auth.uid()));