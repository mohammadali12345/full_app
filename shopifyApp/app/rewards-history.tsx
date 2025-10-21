import { View, Text, FlatList } from "react-native";
import { useLoyalty } from "@/hooks/useLoyalty";
import { formatDate, formatPoints } from "@/utils/format";

export default function RewardsHistory() {
  const { ledger } = useLoyalty();

  return (
    <View style={{ flex: 1, padding: 12 }}>
      <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 8 }}>History</Text>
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
        ListEmptyComponent={<Text>No entries yet.</Text>}
      />
    </View>
  );
}
