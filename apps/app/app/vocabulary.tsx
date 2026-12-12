import { Button } from "@jin/ui/button";
import { EmptyState } from "@jin/ui/empty-state";
import { IconButton } from "@jin/ui/icon-button";
import { IconTile } from "@jin/ui/icon-tile";

import { Centered } from "@/components/centered";
import { TabScreen } from "@/components/tab-screen";

export default function Vocabulary() {
  return (
    <TabScreen
      title="Vocabulary"
      trailing={
        <IconButton
          symbol="plus"
          fill="solid"
          accessibilityLabel="Add words"
          disabled
        />
      }
    >
      <Centered>
        <EmptyState
          icon={
            <IconTile symbol="book.fill" tone="neutral" size="xl" fill="tint" />
          }
          title="No words yet"
          body="Add a word you learned today, or bring in your class notes. Practice starts from here."
          actions={<Button label="Add words" state="disabled" />}
        />
      </Centered>
    </TabScreen>
  );
}
