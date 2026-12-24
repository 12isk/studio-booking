"use client";
import { useActionState, useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { saveBranding, type BrandingState } from "./branding-actions";
import { labelCls } from "@/components/form-bits";
import { BrandPicker } from "@/components/brand-picker";
import { SettingsFooter } from "@/components/settings-footer";
import { LOGO_MAX_FILE_BYTES, logoObjectPath, shrinkLogo } from "@/lib/logo";
import { COVER_TYPES, coverPublicUrl } from "@/lib/studio-page";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import type { Brand } from "@/lib/theme";
import { fr } from "@/lib/i18n/fr";

const t = fr.branding;
type UploadError = "tooBig" | "badType" | "uploadFailed";
const smallLink = "inline-flex h-11 items-center text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline disabled:opacity-60";

/** Logo and colour. With `wizard` (the previous step's address) it is the setup's second step. */
export function BrandingForm(props: { slug: string; studioId: string; name: string; logoPath: string; logoUrl: string | null; brand: Brand; wizard?: string }) {
  const [state, action, pending] = useActionState<BrandingState, FormData>(saveBranding.bind(null, props.slug), { status: "idle" });
  const [logo, setLogo] = useState<{ path: string; url: string | null }>({ path: props.logoPath, url: props.logoUrl });
  const [brand, setBrand] = useState(props.brand);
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
      <div className="mb-8">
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

      <BrandPicker value={brand} onChange={setBrand} name={props.name} logoUrl={logo.url} />

      <SettingsFooter wizard={props.wizard} pending={pending || upload.busy} saved={state.at} error={state.message && t[state.message]} />
    </form>
  );
}
