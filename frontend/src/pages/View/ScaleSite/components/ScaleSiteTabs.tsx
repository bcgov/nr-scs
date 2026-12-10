import { Tab, TabList, TabPanel, TabPanels, Tabs } from "@carbon/react";
import type { StaticLov } from "@/services/lov.service";
import type { ScaleSiteSummary, ScaleSiteTombstone } from "@/services/scaleSites.service";
import type { FC } from "react";
import type { ScaleSiteTabDefinition } from './scaleSiteTabDefinitions';

export type {
  ScaleSiteTabDefinition,
} from './scaleSiteTabDefinitions';

interface Props {
  activeTabIndex: number;
  onTabChange: (selectedIndex: number) => void;
  scaleSiteIdNmbr: string;
  summary: ScaleSiteSummary | null;
  tombstone: ScaleSiteTombstone | null;
  priorityLovs: StaticLov[];
  scaleMethodTypeLovs: StaticLov[];
  /** Sections to render, already filtered by permission by the page. */
  tabs: readonly ScaleSiteTabDefinition[];
}

/**
 * The record's sections as nr-cbr's Structure page lays its out: icon tabs over a grey pane, each
 * section a white card on it (styles/_cbr-layout.scss, components/core/RecordCard).
 */
const ScaleSiteTabs: FC<Props> = ({
  activeTabIndex,
  onTabChange,
  scaleSiteIdNmbr,
  summary,
  tombstone,
  priorityLovs,
  scaleMethodTypeLovs,
  tabs,
}) => {
  return (
    // A wrapper the grey pane can be styled from: <Tabs> renders no element of its own, so its tab
    // list and panels are this div's direct children.
    <div className="record-page__tabs">
      <Tabs
        selectedIndex={activeTabIndex}
        onChange={({ selectedIndex }) => onTabChange(selectedIndex)}
      >
        <TabList contained aria-label="Scale site record sections">
          {tabs.map((tab) => (
            <Tab key={tab.slug} renderIcon={tab.icon} data-testid={`scale-site-tab-${tab.slug}`}>
              {tab.label}
            </Tab>
          ))}
        </TabList>

        <TabPanels>
          {tabs.map((tab, index) => (
            <TabPanel key={tab.slug}>
              {tab.render({
                isActive: activeTabIndex === index,
                scaleSiteIdNmbr,
                summary,
                tombstone,
                priorityLovs,
                scaleMethodTypeLovs,
              })}
            </TabPanel>
          ))}
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default ScaleSiteTabs;
