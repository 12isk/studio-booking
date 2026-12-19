"use client";
import { useActionState, useRef, useState, type CSSProperties } from "react";
import { ImageUp } from "lucide-react";
import { saveBranding, type BrandingState } from "./branding-actions";
import { labelCls, primaryBtn } from "@/components/form-bits";
import { StudioMark } from "@/components/studio-header";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { LOGO_MAX_FILE_BYTES, logoObjectPath, shrinkLogo } from "@/lib/logo";
import { COVER_TYPES, coverPublicUrl } from "@/lib/studio-page";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { fr } from "@/lib/i18n/fr";

const t = fr.branding;
type UploadError = "tooBig" | "badType" | "uploadFailed";
const smallLink = "inline-flex h-11 items-center text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline disabled:opacity-60";

/** Logo and colour. With `wizard` (the previous step's address) it is the setup's second step. */
export function BrandingForm(props: { slug: string; studioId: string; name: string; logoPath: string; logoUrl: string | null; color: string; wizard?: string }) {
  const [state, action, pending] = useActionState<BrandingState, FormData>(saveBranding.bind(null, props.slug), { status: "idle" });
  const [logo, setLogo] = useState<{ path: string; url: string | null }>({ path: props.logoPath, url: props.logoUrl });
  const [color, setColor] = useState(props.color);
  const [upload, setUpload] = useState<{ busy: boolean; error?: UploadError }>({ busy: false });
  const fileRef = useRef<HTMLInputElement>(null);

  // Shrunk here, then sent straight to the studio's folder. It counts only once the form is saved.
  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!COVER_TYPES.includes(file.type)) return setUpload({ busy: false, error: "badType" });
    if (file.size > LOGO_MAX_FILE_BYTES) return setUpload({ busy: false, error: "tooBig" });
    setUpload({ busy: true });
    try {
      const { blob, ext } = await shrinkLogo(file);
      const path = logoObjectPath(props.studioId, ext, crypto.randomUUID());
      const { error } = await createBrowserSupabase().storage.from("branding")
        .upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
      if (error) throw error;
      setLogo({ path, url: coverPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!, path) });
      setUpload({ busy: false });
    } catch (error) {
      console.error("logo", error);
      setUpload({ busy: false, error: "uploadFailed" });
    }
  }

  return (
    <form action={action} onReset={(e) => e.preventDefault()}>
      <input type="hidden" name="logoPath" value={logo.path} />
      {props.wizard && <input type="hidden" name="wizard" value="1" />}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <span className={labelCls}>{t.logo}</span>
          <input ref={fileRef} type="file" accept={COVER_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden="true"
            onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" disabled={upload.busy} onClick={() => fileRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong px-4 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised disabled:opacity-60">
              <ImageUp size={16} strokeWidth={1.5} />{upload.busy ? t.uploading : logo.url ? t.replace : t.choose}
            </button>
            {logo.url && <button type="button" disabled={upload.busy} onClick={() => setLogo({ path: "", url: null })} className={smallLink}>{t.remove}</button>}
          </div>
          <p role={upload.error ? "alert" : undefined} className={`mt-1.5 text-[13px] ${upload.error ? "text-rec-ink" : "text-ink-3"}`}>{upload.error ? t[upload.error] : t.logoHint}</p>
        </div>
        <label className="block">
          <span className={labelCls}>{t.color}</span>
          <span className="flex h-11 items-center gap-3">
            <input type="color" name="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border border-line-strong bg-surface p-1" />
            <span className="timecode text-[13px] text-ink-2">{color}</span>
          </span>
          <span className="mt-1.5 block text-[13px] text-ink-3">{t.colorHint}</span>
        </label>
      </div>

      <div className="mt-6">
        <span className={labelCls}>{t.preview}</span>
        <div style={{ "--brand": color } as CSSProperties} className="flex h-14 items-center justify-between gap-4 rounded-xl border border-line bg-stone px-5">
          <span className="flex min-w-0 items-center gap-2 text-[14px] tracking-[-0.01em]"><StudioMark logoUrl={logo.url} /><span className="truncate">{props.name}</span></span>
          <span aria-hidden="true" className="inline-flex h-8 shrink-0 items-center rounded-full bg-[#080808] px-3.5 text-[14px] font-medium text-white">{fr.studio.book}</span>
        </div>
      </div>

      {state.status === "error" && <p role="alert" className="mt-4 text-[13px] text-rec-ink">{t[state.message ?? "failed"]}</p>}
      {props.wizard ? (
        <StepFooter back={props.wizard}><button disabled={pending || upload.busy} className={nextBtn}>{fr.onboarding.next}</button></StepFooter>
      ) : (
        <div className="mt-6 flex items-center gap-4">
          <button disabled={pending || upload.busy} className={primaryBtn}>{t.save}</button>
          {state.status === "saved" && <p key={state.at} role="status" className="text-[13px] text-ink-2">{t.saved}</p>}
        </div>
      )}
    </form>
  );
}
