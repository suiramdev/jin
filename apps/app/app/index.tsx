import { EmptyState } from "@jin/ui/empty-state";
import { IconButton } from "@jin/ui/icon-button";
import { IconTile } from "@jin/ui/icon-tile";

import { Centered } from "@/components/centered";
import { TabScreen } from "@/components/tab-screen";

export default function Practice() {
  return (
    <TabScreen
      title="Practice"
      trailing={
        <>
          <IconButton symbol="bell" accessibilityLabel="Reminders" disabled />
          <IconButton
            symbol="plus"
            fill="solid"
            accessibilityLabel="Add words"
            disabled
          />
        </>
      }
    >
      <Centered>
        <EmptyState
          icon={
            <IconTile symbol="bolt.fill" tone="neutral" size="xl" fill="tint" />
          }
          title="Nothing to practice yet"
          body="Add words in Vocabulary. Your reviews and exercises show up here."
        />
      </Centered>
    </TabScreen>
  );
}
