import { EmptyState } from "@jin/ui/empty-state";
import { IconTile } from "@jin/ui/icon-tile";

import { Centered } from "@/components/centered";
import { TabScreen } from "@/components/tab-screen";

export default function Progress() {
  return (
    <TabScreen title="Progress">
      <Centered>
        <EmptyState
          icon={
            <IconTile
              symbol="chart.bar.fill"
              tone="neutral"
              size="xl"
              fill="tint"
            />
          }
          title="No progress yet"
          body="Practice a few words and you'll see how each skill is going."
        />
      </Centered>
    </TabScreen>
  );
}
