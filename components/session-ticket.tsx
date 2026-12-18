import type { ReactNode } from "react";

// The booking flow's one rich object: the session as a matte black ticket, same family as the landing pass.
// Tone shifts stay inside one neutral; the notches are real cut-outs (mask), not painted circles.
const notch =
  "radial-gradient(circle 11px at 0 62%, transparent 10px, #000 10.5px), radial-gradient(circle 11px at 100% 62%, transparent 10px, #000 10.5px)";

export function SessionTicket(props: {
  label: ReactNode;
  corner?: ReactNode;
  room: string;
  sub: string;
  date: string;
  time: string;
  amountLabel: string;
  amount: ReactNode;
  side?: ReactNode;
}) {
  return (
    <div
      className="relative w-full rounded-[20px] text-[#ededed] shadow-[0_16px_32px_-12px_rgb(0_0_0/0.4),0_2px_4px_rgb(0_0_0/0.15)]"
      style={{
        background: "linear-gradient(160deg, #222222 0%, #141414 45%, #0d0d0d 100%)",
        WebkitMaskImage: notch, maskImage: notch,
        WebkitMaskComposite: "source-in", maskComposite: "intersect",
      }}
    >
      <div className="pointer-events-none absolute inset-0 rounded-[20px] shadow-[inset_0_1px_0_rgb(255_255_255/0.10)]" />
      <div className="px-6 pt-5 pb-5">
        <div className="flex items-center justify-between gap-4 text-[12px] text-[#a1a1a6]">
          <span className="inline-flex items-center gap-2">{props.label}</span>
          {props.corner && <span className="timecode">{props.corner}</span>}
        </div>
        <p className="mt-5 text-[32px] font-normal leading-none tracking-[-0.03em]">{props.room}</p>
        <p className="mt-2 text-[14px] text-[#a1a1a6]">{props.sub}</p>
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 text-[14px]">
          <span className="first-letter:uppercase">{props.date}</span>
          <span className="timecode">{props.time}</span>
        </p>
      </div>
      <div className="mx-6 border-t border-dashed border-white/15" />
      <div className="flex items-end justify-between gap-4 px-6 pt-4 pb-5">
        <div>
          <p className="text-[12px] text-[#85858b]">{props.amountLabel}</p>
          <p className="timecode mt-1 text-[22px] tabular-nums">{props.amount}</p>
        </div>
        {props.side && <div className="text-right text-[12px] text-[#a1a1a6]">{props.side}</div>}
      </div>
    </div>
  );
}
