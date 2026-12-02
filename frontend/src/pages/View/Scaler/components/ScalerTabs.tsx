import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import type { FC } from 'react';
import type { ScalerSummary } from '@/services/scalers.service';
import type { ScalerTombstone } from '@/services/scalersTombstone.types';
import type { ScalerTabDefinition } from './scalerTabDefinitions';

export type {
  ScalerTabDefinition,
} from './scalerTabDefinitions';

interface Props {
  activeTabIndex: number;
  onTabChange: (selectedIndex: number) => void;
  scalerLicenceNo: string;
  summary: ScalerSummary;
  tombstone?: ScalerTombstone | null;
  /** Sections to render, already filtered by permission by the page. */
  tabs: readonly ScalerTabDefinition[];
}

/**
 * The record's sections as nr-cbr's Structure page lays its out: icon tabs over a grey pane, each
 * section a white card on it (`index.scss`).
 */
const ScalerTabs: FC<Props> = ({
  activeTabIndex,
  onTabChange,
  scalerLicenceNo,
  summary,
  tombstone,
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
        <TabList contained aria-label="Scaler record sections">
          {tabs.map((tab) => (
            <Tab key={tab.slug} renderIcon={tab.icon} data-testid={`scaler-tab-${tab.slug}`}>
              {tab.label}
            </Tab>
          ))}
        </TabList>

        <TabPanels>
          {tabs.map((tab, index) => (
            <TabPanel key={tab.slug}>
              {tab.render({
                isActive: activeTabIndex === index,
                scalerLicenceNo,
                summary,
                tombstone,
              })}
            </TabPanel>
          ))}
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default ScalerTabs;
