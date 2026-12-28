"use client";
import { useActionState, useRef, useState } from "react";
import { ArrowUp, ImageUp, X } from "lucide-react";
import { saveStudioPage, type StudioPageState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { COVER_MAX_BYTES, COVER_TYPES, GALLERY_MAX, coverExtension, coverObjectPath, coverPublicUrl, galleryObjectPath, roomPhotoObjectPath } from "@/lib/studio-page";
import { fr } from "@/lib/i18n/fr";

const t = fr.studioPage;

type Photo = { path: string; url: string };
type RoomPhoto = { id: string; name: string; path: string; url: string | null };
type UploadError = "tooBig" | "badType" | "uploadFailed" | "galleryFull";

export function StudioPageForm(props: { slug: string; studioId: string; locale: "fr" | "en"; tagline: string; contactEmail: string; coverPath: string; coverUrl: string | null; gallery: Photo[]; rooms: RoomPhoto[]; publicUrl: string }) {
  const [state, action] = useActionState<StudioPageState, FormData>(saveStudioPage.bind(null, props.slug), { status: "idle" });
  const [tagline, setTagline] = useState(props.tagline);
  const [contactEmail, setContactEmail] = useState(props.contactEmail);
  const [locale, setLocale] = useState(props.locale);
  const [cover, setCover] = useState<{ path: string; url: string | null }>({ path: props.coverPath, url: props.coverUrl });
  const [gallery, setGallery] = useState<Photo[]>(props.gallery);
  const [rooms, setRooms] = useState<RoomPhoto[]>(props.rooms);
  const [upload, setUpload] = useState<{ busy: boolean; error?: UploadError }>({ busy: false });
  const fileRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  // Files go straight from the browser to the public branding bucket (branding_owner_write checks
  // the studio folder). They count only once the form is saved; unsaved ones are previews.
  async function put(file: File, kind: "cover" | "gallery" | "room"): Promise<Photo | UploadError> {
    const ext = coverExtension(file.type);
    if (!ext) return "badType";
    if (file.size > COVER_MAX_BYTES) return "tooBig";
    const key = crypto.randomUUID();
    const path = kind === "cover" ? coverObjectPath(props.studioId, ext, key)
      : kind === "room" ? roomPhotoObjectPath(props.studioId, ext, key) : galleryObjectPath(props.studioId, ext, key);
    const { error } = await createBrowserSupabase().storage.from("branding")
      .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) { console.error("upload", error); return "uploadFailed"; }
    return { path, url: coverPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!, path) };
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUpload({ busy: true });
    const res = await put(file, "cover");
    if (typeof res === "string") return setUpload({ busy: false, error: res });
    setCover(res);
    setUpload({ busy: false });
  }

  async function onGallery(files: File[]) {
    if (!files.length) return;
    const room = GALLERY_MAX - gallery.length;
    if (room <= 0) return setUpload({ busy: false, error: "galleryFull" });
    setUpload({ busy: true });
    let error: UploadError | undefined = files.length > room ? "galleryFull" : undefined;
    for (const file of files.slice(0, room)) {
      const res = await put(file, "gallery");
      if (typeof res === "string") { error = res; continue; }
      setGallery((g) => [...g, res]);
    }
    setUpload({ busy: false, error });
  }

  async function onRoomFile(roomId: string, file: File | undefined) {
    if (!file) return;
    setUpload({ busy: true });
    const res = await put(file, "room");
    if (typeof res === "string") return setUpload({ busy: false, error: res });
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, ...res } : r)));
    setUpload({ busy: false });
  }
  const setRoomPhoto = (id: string, photo: { path: string; url: string | null }) => setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, ...photo } : r)));

  const move = (i: number) => setGallery((g) => { const n = [...g]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; });

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid max-w-[640px] gap-6">
      <input type="hidden" name="coverPath" value={cover.path} />

      <div>
        <span className={labelCls}>{t.cover}</span>
        <div className="overflow-hidden rounded-xl border border-line bg-raised">
          {cover.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- dashboard preview of a just-uploaded file
            <img src={cover.url} alt="" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()}
              className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-surface">
              <ImageUp size={16} strokeWidth={1.5} />
              {upload.busy ? t.uploading : t.choose}
            </button>
          )}
        </div>
        <div className="mt-2 flex items-center gap-4 text-[13px]">
          <input ref={fileRef} type="file" accept={COVER_TYPES.join(",")} className="sr-only" tabIndex={-1}
            onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          {cover.url && (
            <>
              <button type="button" disabled={upload.busy} onClick={() => fileRef.current?.click()} className="text-ink underline-offset-4 hover:underline">
                {upload.busy ? t.uploading : t.replace}
              </button>
              <button type="button" onClick={() => setCover({ path: "", url: null })} className="text-ink-2 underline-offset-4 hover:text-ink hover:underline">{t.remove}</button>
            </>
          )}
          <span className="text-ink-3">{t.coverHint}</span>
        </div>
        {upload.error && <p role="alert" className="mt-2 text-[13px] text-rec-ink">{t[upload.error]}</p>}
      </div>

      <div>
        <span className={labelCls}>{t.gallery}</span>
        {gallery.map((p) => <input key={p.path} type="hidden" name="gallery" value={p.path} />)}
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {gallery.map((p, i) => (
            <li key={p.path} className="group relative overflow-hidden rounded-lg border border-line bg-raised">
              {/* eslint-disable-next-line @next/next/no-img-element -- dashboard thumbnail */}
              <img src={p.url} alt="" className="aspect-square w-full object-cover" />
              <span className="timecode absolute left-1.5 top-1.5 rounded bg-black/55 px-1 text-[11px] text-white">{String(i + 1).padStart(2, "0")}</span>
              <span className="absolute right-1.5 top-1.5 flex gap-1">
                {i > 0 && (
                  <button type="button" onClick={() => move(i)} aria-label={t.moveUp} className="grid size-6 place-items-center rounded bg-black/55 text-white hover:bg-black/75">
                    <ArrowUp size={13} strokeWidth={1.5} />
                  </button>
                )}
                <button type="button" onClick={() => setGallery((g) => g.filter((x) => x.path !== p.path))} aria-label={t.remove} className="grid size-6 place-items-center rounded bg-black/55 text-white hover:bg-black/75">
                  <X size={13} strokeWidth={1.5} />
                </button>
              </span>
            </li>
          ))}
          {gallery.length < GALLERY_MAX && (
            <li>
              <button type="button" disabled={upload.busy} onClick={() => galleryRef.current?.click()}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-[12px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised">
                <ImageUp size={16} strokeWidth={1.5} />
                {upload.busy ? t.uploading : t.addPhotos}
              </button>
            </li>
          )}
        </ul>
        <input ref={galleryRef} type="file" multiple accept={COVER_TYPES.join(",")} className="sr-only" tabIndex={-1}
          onChange={(e) => { void onGallery([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <p className="mt-2 text-[13px] text-ink-3">{t.galleryHint}</p>
      </div>

      {rooms.length > 0 && (
        <div>
          <span className={labelCls}>{t.roomPhotos}</span>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {rooms.map((r) => (
              <li key={r.id}>
                <input type="hidden" name="roomId" value={r.id} />
                <input type="hidden" name="roomPhoto" value={r.path} />
                <input type="file" accept={COVER_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden="true"
                  onChange={(e) => { void onRoomFile(r.id, e.target.files?.[0]); e.target.value = ""; }} />
                <button type="button" disabled={upload.busy} onClick={(e) => (e.currentTarget.previousElementSibling as HTMLInputElement | null)?.click()} aria-label={`${t.roomPhoto} · ${r.name}`}
                  className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-line-strong bg-raised text-ink-2 transition-colors duration-150 ease-studio hover:bg-surface">
                  {r.url
                    // eslint-disable-next-line @next/next/no-img-element -- dashboard thumbnail
                    ? <img src={r.url} alt="" className="size-full object-cover" />
                    : <ImageUp size={16} strokeWidth={1.5} />}
                </button>
                <span className="mt-1.5 flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate">{r.name}</span>
                  {r.url && <button type="button" onClick={() => setRoomPhoto(r.id, { path: "", url: null })} className="text-ink-2 underline-offset-4 hover:text-ink hover:underline">{t.remove}</button>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-ink-3">{t.roomPhotosHint}</p>
        </div>
      )}

      <label className="block">
        <span className={labelCls}>{t.tagline}</span>
        <input name="tagline" value={tagline} maxLength={140} onChange={(e) => setTagline(e.target.value)} className={inputCls} />
        <span className="mt-1.5 flex justify-between text-[13px] text-ink-3">
          <span>{t.taglineHint}</span><span className="timecode">{tagline.length}/140</span>
        </span>
      </label>

      <label className="block">
        <span className={labelCls}>{t.contactEmail}</span>
        <input name="contactEmail" type="email" autoComplete="email" value={contactEmail} maxLength={120}
          onChange={(e) => setContactEmail(e.target.value)} className={inputCls} />
        <span className="mt-1.5 block text-[13px] text-ink-3">{t.contactEmailHint}</span>
      </label>

      <label className="block">
        <span className={labelCls}>{t.language}</span>
        <select name="locale" value={locale} onChange={(e) => setLocale(e.target.value as "fr" | "en")} className={inputCls}>
          <option value="fr">{t.languages.fr}</option>
          <option value="en">{t.languages.en}</option>
        </select>
        <span className="mt-1.5 block text-[13px] text-ink-3">{t.languageHint}</span>
      </label>

      <div className="flex items-center gap-4">
        <SubmitButton disabled={upload.busy} className={primaryBtn}>{t.save}</SubmitButton>
        {state.status === "saved" && <p key={state.at} className="text-[13px] text-ink-2">{t.saved}</p>}
        {state.status === "error" && <p role="alert" className="text-[13px] text-rec-ink">{t[state.message ?? "failed"]}</p>}
        <a href={props.publicUrl} target="_blank" rel="noreferrer" className="ml-auto text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">{t.view}</a>
      </div>
    </form>
  );
}
