import { IconTile } from "@jin/ui/icon-tile";
import { ListButton } from "@jin/ui/list-button";
import { ListSection } from "@jin/ui/list-section";
import { SectionHeader } from "@jin/ui/section-header";
import { SettingRow } from "@jin/ui/setting-row";
import { View } from "react-native";

import { TabScreen } from "@/components/tab-screen";
import { useAccount } from "@/lib/account";
import { useReferenceStatus } from "@/lib/reference-status";
import { useSyncStatus } from "@/lib/sync-status";

export default function Profile() {
  const { account, signOut } = useAccount();
  const sync = useSyncStatus();
  const reference = useReferenceStatus();

  return (
    <TabScreen title="Profile" grouped>
      <View>
        <SectionHeader title="Account" />
        <ListSection>
          <SettingRow
            icon={<IconTile symbol="person.fill" tone="accent" />}
            label={account?.email ?? ""}
            trailing="none"
            divider={false}
          />
          <SettingRow
            icon={<IconTile symbol="arrow.triangle.2.circlepath" tone="blue" />}
            label="Sync"
            value={sync}
            trailing="none"
          />
          <SettingRow
            icon={
              <IconTile symbol="character.book.closed.fill" tone="violet" />
            }
            label="Dictionary"
            value={reference}
            trailing="none"
          />
        </ListSection>
      </View>
      <ListSection>
        <ListButton
          label="Sign out"
          tone="accent"
          align="center"
          divider={false}
          onPress={signOut}
        />
      </ListSection>
    </TabScreen>
  );
}
