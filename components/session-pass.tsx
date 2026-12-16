import type { Dictionary } from "@/lib/i18n/fr";

// The one rich object on the landing page: a matte black session pass, built in code.
// Tone shifts stay inside one neutral; the notches are real cut-outs (mask), not painted circles.
export function SessionPass({ t }: { t: Dictionary["landing"] }) {
  const notch = "radial-gradient(circle 11px at 0 66%, transparent 10px, #000 10.5px), radial-gradient(circle 11px at 100% 66%, transparent 10px, #000 10.5px)";
  return (
    <div
      className="relative w-full max-w-[460px] rounded-[20px] text-[#ededed] shadow-[0_24px_48px_-12px_rgb(0_0_0/0.45),0_2px_4px_rgb(0_0_0/0.2)]"
      style={{
        background: "linear-gradient(160deg, #222222 0%, #141414 45%, #0d0d0d 100%)",
        WebkitMaskImage: notch, maskImage: notch,
        WebkitMaskComposite: "source-in", maskComposite: "intersect",
      }}
    >
      <div className="pointer-events-none absolute inset-0 rounded-[20px] shadow-[inset_0_1px_0_rgb(255_255_255/0.10)]" />
      <div className="px-7 pt-6 pb-5">
        <div className="flex items-center justify-between text-[13px] text-[#a1a1a6]">
          <span>{t.passLabel}</span>
          <span className="timecode">{t.passRef}</span>
        </div>
        <p className="mt-6 text-[32px] font-medium leading-none tracking-[-0.02em]">{t.passRoom}</p>
        <p className="mt-2 text-[14px] text-[#a1a1a6]">{t.passStudio}</p>
        <p className="mt-5 flex items-baseline gap-3 text-[15px]">
          <span>{t.passDate}</span>
          <span className="timecode text-[#ededed]">{t.passTime}</span>
        </p>
      </div>
      <div className="mx-7 border-t border-dashed border-white/15" />
      <div className="flex items-end justify-between px-7 pt-4 pb-6">
        <div>
          <p className="text-[13px] text-[#85858b]">{t.passDeposit}</p>
          <p className="timecode mt-1 text-[18px]">{t.passAmount}</p>
        </div>
        <div className="text-right">
          <p className="text-[14px]">{t.passGuest}</p>
          <p className="mt-1 text-[13px] text-[#a1a1a6]">{t.passMethod}</p>
        </div>
      </div>
    </div>
  );
}
