import type { ReactNode } from "react";
import { Bone, FieldBone, Loading, TextBone } from "@/components/skeleton";

// The guest pages while they load, on their stone ground. The studio isn't known yet: no name, no colour.

function Frame({ children, narrow = true }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-stone text-ink">
      <Loading>
        <div className="border-b border-line">
          <div className="mx-auto flex h-14 w-full max-w-[1080px] items-center justify-between gap-4 px-5 md:px-10">
            <TextBone width="w-32" /><Bone className="h-8 w-28 rounded-full" />
          </div>
        </div>
        <div className={narrow ? "mx-auto w-full max-w-[640px] flex-1 px-5 pt-10 pb-16 md:pt-16" : "flex-1"}>{children}</div>
      </Loading>
    </div>
  );
}

const Title = () => <Bone className="h-[35px] w-64 max-w-full" />;

/** Before the server knows which studio, and so which page, it is: what they all share. Then the page's own takes over. */
export const StudioSkeleton = () => <Frame><Title /><Bone className="mt-8 h-56 rounded-xl" /></Frame>;

/** /reserver: the list of services. */
export function ReserveSkeleton() {
  return (
    <Frame>
      <Title />
      <div className="mt-8">
        <TextBone className="mb-3 text-[14px]" width="w-20" />
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {["w-40", "w-28", "w-48", "w-32"].map((w) => (
            <li key={w} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3"><TextBone className="text-[18px]" width={w} /><TextBone width="w-20" /></li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}

/** The times of a day, under the days. */
export function SlotBones({ grid }: { grid: string }) {
  return <div className={`grid gap-2 ${grid}`}>{Array.from({ length: 12 }, (_, i) => <Bone key={i} className="h-10 rounded-lg" />)}</div>;
}

export function LookupSkeleton() {
  return (
    <Frame>
      <Title />
      <TextBone className="mt-8" width="w-80" />
      <FieldBone className="mt-6" control="h-11" />
      <Bone className="mt-6 h-12 rounded-full" />
    </Frame>
  );
}

/** Back from the payment page: the session's ticket, then what happens next. */
export function TicketSkeleton() {
  return (
    <Frame>
      <Bone className="h-[264px] rounded-[20px]" />
      <TextBone className="mt-8 text-[22px]" width="w-64" />
      <TextBone className="mt-2" width="w-full" /><TextBone width="w-2/3" />
    </Frame>
  );
}

export function TextPageSkeleton() {
  return (
    <Frame>
      <Title />
      {[0, 1, 2].map((i) => <div key={i} className="mt-10"><TextBone className="mb-3 text-[18px]" width="w-48" /><TextBone width="w-full" /><TextBone width="w-full" /><TextBone width="w-3/5" /></div>)}
    </Frame>
  );
}

/** The studio's page: its name in the middle, the button, the figures, the cover. */
export function HomeSkeleton() {
  return (
    <Frame narrow={false}>
      <div className="mx-auto flex max-w-[1080px] flex-col items-center px-5 pt-16 md:px-10 md:pt-24">
        <Bone className="h-7 w-44 rounded-full" />
        <Bone className="mt-6 h-[45px] w-72 max-w-full md:h-[78px] md:w-[480px]" />
        <TextBone className="mt-5 text-[18px] md:text-[22px]" width="w-56 md:w-80" />
        <Bone className="mt-9 h-12 w-44 rounded-full" />
        <TextBone className="mt-10" width="w-64" />
      </div>
      <Bone className="mx-5 mt-14 h-[52vh] min-h-[280px] rounded-2xl md:mx-auto md:mt-20 md:h-[80vh] md:max-w-[1000px]" />
    </Frame>
  );
}
