// app/components/Header.tsx
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../utils/ThemeContext";

interface HeaderProps {
  title?: string;
  onBurgerPress: () => void;
  showBack?: boolean;
}

export default function Header({ title = "Lumina", onBurgerPress, showBack }: HeaderProps) {
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.primary,
          paddingTop: insets.top + 10,
        },
      ]}
    >
      {/* Left: burger or back */}
      <TouchableOpacity
        style={styles.iconBtn}
        onPress={showBack ? () => router.back() : onBurgerPress}
      >
        <Ionicons
          name={showBack ? "arrow-back" : "menu"}
          size={26}
          color="#FFFFFF"
        />
      </TouchableOpacity>

      {/* Center: title with logo icon */}
      <View style={styles.titleRow}>
        <FontAwesome5 name="bolt" size={16} color="#F59E0B" />
        <Text style={styles.title}>{title}</Text>
      </View>

      {/* Right: profile */}
      <TouchableOpacity
        style={styles.iconBtn}
        onPress={() => router.push("/account-settings" as any)}
      >
        <Ionicons name="person-circle-outline" size={28} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 20,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 1,
  },
});
