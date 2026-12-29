import { useEffect } from "react";

import { UnlockFamily, useUnlocked } from "@/components/FamilyPassword";
import { FamilyTree } from "@/components/FamilyTree";
import { WellKnown } from "@/components/WellKnown";
import { wellKnown } from "@/lib/kin";
import { leave, leftAt } from "@/lib/left-at";
import { REACH, type Reach, reaches, reachOf, steps } from "@/lib/reach";
import { navigate, useTree, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Page, pill, Tabs } from "@/ui";

/** How far out the family tree was last, for coming back to it from Well known. */
const picked = () => (leftAt("Family tree reach") as Reach | undefined) ?? "second-cousins";
const MODES = ["Well known", "Family tree"] as const;
const ReachPick = ({ reach }: { reach: Reach }) => (
  <div
    className={cn(
      pill,
      "pointer-events-auto max-w-full phone:text-[13px] phone:max-[350px]:text-[11px] phone:[&_button]:px-[9px] phone:max-[389px]:[&_button]:px-1.5",
    )}
  >
    <Tabs
      variant="bar"
      items={reaches.map((r) => REACH[r])}
      value={REACH[reach]}
      onChange={(label) => navigate({ show: reaches.find((r) => REACH[r] === label), family: undefined })}
    />
  </div>
);
const ModeTabs = ({ known }: { known: boolean }) => (
  <Tabs
    variant="bar"
    items={MODES}
    value={known ? "Well known" : "Family tree"}
    onChange={(m) =>
      (m === "Well known") !== known &&
      navigate({
        show: m === "Family tree" ? picked() : undefined,
        family: undefined,
        person: undefined,
      })
    }
  />
);
export function RelativesView({ onPerson }: { onPerson: (id: string) => void }) {
  const state = useUrlState(),
    { family, person } = state,
    anyKnown = useTree(() => wellKnown).length > 0,
    unlocked = useUnlocked(),
    asked = reachOf(state);
  useEffect(() => {
    if (asked && !family) leave("Family tree reach", asked);
  }, [asked, family]);
  if (!asked && anyKnown)
    return (
      <Page
        tab="Relatives known"
        tabs={<ModeTabs known />}
        pad="px-6 pt-[110px] pb-[120px] short:pt-[76px] short:pb-20 phone:px-4 phone:pt-4 phone:pb-8"
        className="phone:top-[108px] phone:bottom-14"
      >
        <WellKnown onPerson={onPerson} />
      </Page>
    );
  const reach = asked ?? picked(),
    lock = !unlocked && !person;
  return (
    <>
      <FamilyTree
        reach={steps(reach)}
        lock={lock}
        panel={!!person}
        selected={person ?? family}
        onPerson={onPerson}
      />
      <div
        className={cn(
          "pointer-events-none absolute top-5 left-1/2 flex w-max max-w-full -translate-x-1/2 flex-col items-center gap-2 phone:top-[66px] short:top-2",
          person && "phone:hidden short:hidden",
        )}
      >
        {anyKnown && (
          <div className={cn(pill, "pointer-events-auto")}>
            <ModeTabs known={false} />
          </div>
        )}
        <div className="flex max-w-full flex-col items-center gap-2 short:flex-row short:flex-wrap short:justify-center">
          <ReachPick reach={reach} />
          {lock && <UnlockFamily />}
        </div>
      </div>
    </>
  );
}
