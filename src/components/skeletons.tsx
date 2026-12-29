import type { ReactNode } from "react";

import { inMysteries, inVideos, type UrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";

const SkeletonBox = ({ rounded = "rounded", className }: { rounded?: string; className?: string }) => (
  <div className={cn("animate-pulse bg-foreground/10", rounded, className)} />
);
const SkeletonText = ({
  size = "h-3.5 w-full",
  rounded,
  className,
}: {
  size?: string;
  rounded?: string;
  className?: string;
}) => <SkeletonBox rounded={rounded} className={cn(size, className)} />;
const many = (n: number) => Array.from({ length: n }, (_, i) => i);
const SkeletonRow = () => (
  <div className="flex items-center gap-3">
    <SkeletonBox rounded="rounded-full" className="size-[34px] shrink-0" />
    <div className="flex-1 space-y-2">
      <SkeletonText size="h-3.5 w-1/2" />
      <SkeletonText size="h-3 w-1/3" />
    </div>
  </div>
);

const Status = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <div role="status" aria-label="Loading" className={className}>
    {children}
  </div>
);
export const RowsSkeleton = () => (
  <Status className="space-y-5 py-2.5">
    {many(6).map((i) => (
      <SkeletonRow key={i} />
    ))}
  </Status>
);
/** What is in a panel, by what is open in the address. */
export function PanelSkeleton({ person, place, leads, artifact }: UrlState) {
  if (!person && (place || leads))
    return (
      <Status>
        <SkeletonText size="h-7 w-3/5" />
        <SkeletonText size="h-3.5 w-2/5" className="mt-2 mb-5" />
        {place && <SkeletonBox rounded="rounded-[10px]" className="mb-2.5 h-11" />}
        <div className="space-y-5 py-2.5">
          {many(8).map((i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      </Status>
    );
  return (
    <Status>
      {person ? (
        <>
          <div className="mb-[22px] flex items-center gap-[18px]">
            <SkeletonBox rounded="rounded-full" className="size-[78px] shrink-0" />
            <div className="flex-1">
              <SkeletonText size="h-7 w-4/5" />
              <SkeletonText size="h-3.5 w-1/2" className="mt-2" />
              <SkeletonText size="h-6 w-2/5" rounded="rounded-full" className="mt-2" />
            </div>
          </div>
          <SkeletonBox rounded="rounded-full" className="mb-6 h-[41px]" />
        </>
      ) : (
        <>
          {artifact && <SkeletonBox rounded="rounded-lg" className="mx-auto mb-4 h-[40dvh] w-4/5" />}
          <SkeletonText size="h-7 w-4/5" className="mb-5" />
        </>
      )}
      <div className="space-y-3">
        <SkeletonText />
        <SkeletonText />
        <SkeletonText size="h-3.5 w-3/5" />
      </div>
    </Status>
  );
}
/** The tabs in the middle at the top. */
const Bar = ({
  top = "top-5 phone:top-[66px] short:top-2",
  className,
}: {
  top?: string;
  className: string;
}) => (
  <div
    className={cn(
      "absolute left-1/2 h-11 max-w-full -translate-x-1/2 rounded-full bg-background",
      top,
      className,
    )}
  >
    <SkeletonBox rounded="rounded-full" className="size-full" />
  </div>
);
const pageBase = "absolute inset-0 overflow-hidden px-6";
const page = `${pageBase} pt-[110px] short:pt-[76px]`;

/** A row for each generation, with whoever it starts from at the bottom. */
function FamilyTreeSkeleton({ show }: UrlState) {
  const rows = { family: 2, "first-cousins": 3, "second-cousins": 4, "third-cousins": 5 }[show ?? ""] ?? 6;
  return (
    <Status className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-x-0 top-[220px] bottom-[84px] flex flex-col justify-end phone:top-[260px] phone:bottom-[124px] short:top-[160px] short:bottom-14">
        <div className="my-auto flex flex-col-reverse gap-6 phone:gap-4 short:gap-4">
          {many(rows).map((i) => (
            <div
              key={i}
              className="relative flex h-[70px] shrink-0 items-center justify-center gap-6 border-y border-border/60 bg-muted/35 pl-[124px] phone:h-14 phone:pl-0 short:h-[50px]"
            >
              {many(Math.min(2 ** i, 8)).map((n) => (
                <SkeletonBox
                  key={n}
                  rounded="rounded-xl"
                  className="h-12 w-[136px] shrink-0 phone:h-10 short:h-9"
                />
              ))}
              <div className="absolute -inset-y-px left-0 w-[136px] bg-background pt-1 pl-4 phone:hidden">
                <SkeletonText size="h-3.5 w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <Bar className="w-[212px]" />
      <Bar top="top-[71px] phone:top-[117px] short:top-[59px]" className="w-[472px]" />
    </Status>
  );
}
const WellKnownSkeleton = () => (
  <Status className={cn(page, "phone:px-4 phone:pt-[124px]")}>
    <Bar className="w-[212px]" />
    <div className="mx-auto max-w-[1160px]">
      <SkeletonText size="h-8 w-60 phone:h-7" className="mb-4 phone:mb-3" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(max(205px,(100%-4rem)/5),1fr))] gap-4 phone:grid-cols-2 phone:gap-3 short:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] short:gap-3">
        {many(10).map((i) => (
          <SkeletonBox
            key={i}
            rounded="rounded-2xl"
            className="h-[322px] max-w-[280px] phone:h-[290px] short:h-56"
          />
        ))}
      </div>
    </div>
  </Status>
);
const GallerySkeleton = () => (
  <Status className={cn(page, "phone:pt-[132px]")}>
    <Bar className="w-[181px]" />
    <div className="mx-auto grid max-w-[1300px] grid-cols-[repeat(auto-fill,minmax(min(100%,max(220px,(100%-10rem)/5)),1fr))] items-center gap-x-10 gap-y-14">
      {many(10).map((i) => (
        <div key={i}>
          <SkeletonBox className={i % 5 === 4 ? "h-36" : i % 2 ? "h-52" : "h-72"} />
          <SkeletonText size="h-3.5 w-2/3" className="mx-auto mt-3" />
        </div>
      ))}
    </div>
  </Status>
);
const TimelineSkeleton = () => (
  <Status className={page}>
    <div className="mx-auto max-w-[900px]">
      {many(6).map((i) => (
        <div
          key={i}
          className="grid grid-cols-[110px_170px_minmax(0,1fr)] gap-x-11 pb-[52px] phone:grid-cols-[58px_minmax(0,1fr)] phone:gap-x-[30px] short:grid-cols-[110px_110px_minmax(0,1fr)]"
        >
          <SkeletonText size="h-7 w-[68px] phone:h-5 phone:w-12" className="mt-1 ml-auto" />
          <SkeletonBox rounded="rounded-md" className="mt-2 h-24 phone:hidden" />
          <div className="space-y-2.5">
            <SkeletonText size="h-6 w-3/5 phone:h-14 phone:w-4/5" className="mt-1" />
            <SkeletonText size="h-3.5 w-2/5" />
            <SkeletonText size="h-3.5 w-4/5" />
            <SkeletonText size="h-3.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  </Status>
);
const Story = () => (
  <div className="mb-[72px]">
    <SkeletonText size="h-4 w-48" className="mx-auto" />
    <SkeletonText size="h-8 w-56" className="mx-auto mt-4 mb-7" />
    <div className="space-y-4">
      {many(7).map((i) => (
        <SkeletonText key={i} size={i % 4 === 3 ? "h-3.5 w-3/5" : undefined} />
      ))}
    </div>
  </div>
);
function SummarySkeleton({ show }: UrlState) {
  const story = show?.startsWith("story-"); // a link to one opens at that story, right under the tabs
  return (
    <Status
      className={cn(
        pageBase,
        "bg-surface",
        story ? "pt-20 phone:pt-[126px] short:pt-16" : "pt-[110px] phone:pt-[132px] short:pt-[76px]",
      )}
    >
      <Bar className="w-[249px]" />
      {inMysteries(show) ? (
        <div className="flex h-[calc(100%-80px)] flex-col items-center justify-center *:shrink-0 short:justify-start">
          <SkeletonBox
            rounded="rounded-md"
            className="h-[24dvh] w-[min(100%,340px)] phone:h-[17dvh] short:h-[30dvh]"
          />
          <SkeletonText size="h-10 w-[min(100%,640px)]" className="mt-6" />
          <SkeletonText size="h-3.5 w-48" className="mt-5 mb-6" />
          <div className="w-full max-w-xl space-y-3.5">
            <SkeletonText />
            <SkeletonText />
            <SkeletonText size="h-3.5 w-3/5" className="mx-auto" />
          </div>
          <SkeletonBox rounded="rounded-full" className="mt-auto h-11 w-52 short:hidden" />
        </div>
      ) : show === "videos" ? (
        <div className="mx-auto max-w-4xl">
          <SkeletonText
            size="h-[68px] w-[min(100%,420px)] phone:h-[45px]"
            className="mx-auto mb-7 phone:mb-5"
          />
          <div className="grid grid-cols-2 gap-x-7 gap-y-8 phone:grid-cols-1 phone:gap-y-6">
            {many(4).map((i) => (
              <div key={i}>
                <SkeletonBox rounded="rounded-xl" className="aspect-video" />
                <SkeletonText size="h-7 w-1/2" className="mt-3" />
                <SkeletonText className="mt-3" />
                <SkeletonText size="h-3.5 w-3/5" className="mt-2" />
              </div>
            ))}
          </div>
        </div>
      ) : inVideos(show) ? (
        <div className="mx-auto max-w-[min(100%,100dvh,72rem)] short:max-w-2xl">
          <SkeletonBox
            rounded="rounded-xl"
            className="mx-auto aspect-video short:max-w-[calc((100dvh-145px)*16/9)]"
          />
          <SkeletonText size="h-9 w-56" className="mt-6" />
          <SkeletonText size="h-3.5 w-36" className="mt-3" />
          <SkeletonText size="h-7 w-48" className="mt-10" />
        </div>
      ) : (
        <div className="mx-auto max-w-[600px]">
          {!story && <SkeletonText size="h-14 w-4/5 phone:h-10" className="mx-auto mb-[90px]" />}
          <Story />
          <Story />
        </div>
      )}
    </Status>
  );
}
/** The shape of the page that is on its way, so nothing jumps when it comes. */
export function ViewSkeleton(state: UrlState) {
  if (state.view === "Relatives")
    return state.show || state.family ? <FamilyTreeSkeleton {...state} /> : <WellKnownSkeleton />;
  if (state.view === "Artifacts") return <GallerySkeleton />;
  if (state.view === "Timeline") return <TimelineSkeleton />;
  if (state.view === "Summary") return <SummarySkeleton {...state} />;
  return <Status className="absolute inset-0 bg-map-sea" />;
}
