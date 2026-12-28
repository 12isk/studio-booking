import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthCard, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { FormBones, Loading, TextBone } from "@/components/skeleton";
import { readInvitation } from "@/lib/invitations";
import { createSessionClient } from "@/lib/supabase/server";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { switchAccount } from "./actions";
import { AcceptForm, CreateAccountForm } from "./form";

const t = fr.invitation;
// The address holds the token: keep it out of search engines and of other sites' Referer.
// Not "no-referrer": a form sent before hydration would carry `Origin: null`, which Next refuses.
export const metadata: Metadata = { robots: { index: false }, referrer: "same-origin" };

export default function InvitationPage({ params }: PageProps<"/invitation/[token]">) {
  return (
    <Suspense fallback={<InvitationSkeleton />}>
      <InvitationCard params={params} />
    </Suspense>
  );
}

function InvitationSkeleton() {
  return (
    <div className="app flex min-h-dvh flex-col bg-stone">
      <Loading>
        <div className="flex flex-1 items-start justify-center px-6 pt-28 pb-24 md:items-center md:pt-16">
          <div className="w-full max-w-[400px] rounded-2xl border border-line bg-surface p-8">
            <TextBone className="text-[20px]" width="w-56" /><TextBone className="mt-1 mb-8" width="w-44" />
            <FormBones />
          </div>
        </div>
      </Loading>
    </div>
  );
}

// Opening the link changes nothing (mail scanners open links too). Only the forms accept.
async function InvitationCard({ params }: { params: PageProps<"/invitation/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createSessionClient();
  const [invitation, { data: { user } }] = await Promise.all([readInvitation(token), supabase.auth.getUser()]);

  if (!invitation || invitation.state !== "open") {
    const error = !invitation ? "invite_invalid" : invitation.state === "accepted" ? "invite_accepted" : "invite_expired";
    const askAgain = invitation?.kind === "signup" && invitation.state === "expired";
    return (
      <AuthCard title={t.goneTitle} subtitle={t.errors[error]}>
        <Link href={askAgain ? "/inscription" : "/connexion"} className={`${authPrimary} flex h-11 items-center justify-center`}>
          {askAgain ? t.toSignup : t.toSignIn}
        </Link>
      </AuthCard>
    );
  }

  const member = invitation.kind === "member";
  const title = member ? fill(t.memberTitle, { studio: invitation.studioName ?? "" }) : t.signupTitle;
  const other = user?.email && user.email.toLowerCase() !== invitation.email;
  return (
    <AuthCard title={title} subtitle={member ? t.memberHint : t.signupHint}>
      {other ? (
        <form action={switchAccount.bind(null, token)} className="space-y-4">
          <p className="text-[14px] leading-[22px] text-ink-2">{fill(t.otherAccount, { invited: invitation.email, email: user.email! })}</p>
          <SubmitButton className={`${authPrimary} h-11`}>{fr.auth.signOut}</SubmitButton>
        </form>
      ) : user ? <AcceptForm token={token} email={invitation.email} /> : <CreateAccountForm token={token} email={invitation.email} />}
    </AuthCard>
  );
}
