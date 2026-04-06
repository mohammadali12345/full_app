import { View, Text, FlatList } from "react-native";
import { HeaderBackButton } from "@/components/HeaderBackButton";
import { useRouter } from "expo-router";
import { useLoyalty } from "@/hooks/useLoyalty";
import { formatDate, formatPoints } from "@/utils/format";
import { APP_SCREEN_BACKGROUND } from "@/constants/appTheme";

export default function RewardsHistory() {
  const router = useRouter();
  const { ledger } = useLoyalty();

  return (
    <View style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>
      {/* Header with back button */}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: 48, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }}>
        <HeaderBackButton
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            }
          }}
          style={{ marginRight: 8 }}
        />
        <Text style={{ fontSize: 20, fontWeight: "700" }}>Rewards History</Text>
      </View>

      <View style={{ flex: 1, padding: 12 }}>
        <FlatList
          data={ledger}
          keyExtractor={(i) => i.id}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={({ item }) => (
            <View style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#e5e7eb" }}>
              <Text style={{ fontWeight: "600" }}>{item.reason}</Text>
              <Text>{formatDate(item.createdAt)}</Text>
              <Text>
                Δ {formatPoints(item.delta)} • Balance {formatPoints(item.balanceAfter)}
              </Text>
            </View>
          )}
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: '#6B7280', marginTop: 20 }}>No entries yet.</Text>}
        />
      </View>
    </View>
  );
}
