import { View, Text, FlatList, TouchableOpacity } from "react-native";
import { FontAwesome } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useLoyalty } from "@/hooks/useLoyalty";
import { formatDate, formatPoints } from "@/utils/format";

export default function RewardsHistory() {
  const router = useRouter();
  const { ledger } = useLoyalty();

  return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      {/* Header with back button */}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: 48, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }}>
        <TouchableOpacity
          onPress={() => {
            requestAnimationFrame(() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.push('/(tabs)/');
              }
            });
          }}
          style={{ marginRight: 12 }}
          activeOpacity={0.3}
        >
          <FontAwesome name="arrow-left" size={28} color="#000" />
        </TouchableOpacity>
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
