// app/components/Sidebar.tsx
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useTheme } from "../utils/ThemeContext";

const { width } = Dimensions.get("window");
const SIDEBAR_WIDTH = width * 0.72;

interface SidebarProps {
  visible: boolean;
  onClose: () => void;
  paymentStatus: "PAID" | "UNPAID" | null;
  studentId?: string;
}

interface SidebarItemProps {
  icon: React.ReactNode;
  label: string;
  badge?: React.ReactNode;
  onPress: () => void;
  textColor: string;
}

function SidebarItem({ icon, label, badge, onPress, textColor }: SidebarItemProps) {
  return (
    <TouchableOpacity style={styles.item} onPress={onPress}>
      <View style={styles.itemLeft}>
        {icon}
        <Text style={[styles.itemLabel, { color: textColor }]}>{label}</Text>
      </View>
      {badge}
    </TouchableOpacity>
  );
}

export default function Sidebar({ visible, onClose, paymentStatus, studentId }: SidebarProps) {
  const { theme, toggleDark } = useTheme();
  const router = useRouter();
  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 80,
        friction: 12,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: -SIDEBAR_WIDTH,
        useNativeDriver: true,
        duration: 200,
      }).start();
    }
  }, [visible]);

  const navigate = (path: string) => {
    onClose();
    setTimeout(() => router.push(path as any), 220);
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem("studentId");
    onClose();
    setTimeout(() => router.replace("/login"), 220);
  };

  const isPaid = paymentStatus === "PAID";

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={onClose}
    >
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      {/* Drawer */}
      <Animated.View
        style={[
          styles.drawer,
          {
            backgroundColor: theme.colors.surface,
            transform: [{ translateX: slideAnim }],
          },
        ]}
      >
        {/* Header Band */}
        <View style={[styles.drawerHeader, { backgroundColor: theme.colors.primary }]}>
          <FontAwesome5 name="bolt" size={22} color="#F59E0B" />
          <Text style={styles.drawerTitle}>Lumina</Text>
        </View>

        {/* Payment Status */}
        <TouchableOpacity
          style={[styles.paymentBanner, { backgroundColor: isPaid ? "#D1FAE5" : "#FEF3C7" }]}
          onPress={() => !isPaid && navigate("/payment")}
          disabled={isPaid}
        >
          <Ionicons
            name={isPaid ? "checkmark-circle" : "warning"}
            size={20}
            color={isPaid ? "#059669" : "#F59E0B"}
          />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.paymentLabel, { color: isPaid ? "#065F46" : "#92400E" }]}>
              Subscription
            </Text>
            <Text style={[styles.paymentStatus, { color: isPaid ? "#059669" : "#D97706" }]}>
              {isPaid ? "✓ Active — Paid" : "Unpaid — Tap to Pay"}
            </Text>
          </View>
          {!isPaid && (
            <View style={styles.payBadge}>
              <Text style={styles.payBadgeText}>PAY</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Nav Items */}
        <View style={styles.navSection}>
          <SidebarItem
            icon={<MaterialIcons name="school" size={22} color={theme.colors.primary} />}
            label="Study Plan"
            onPress={() => navigate("/study-plan")}
            textColor={theme.colors.text}
          />
          <SidebarItem
            icon={<Ionicons name="shield-checkmark-outline" size={22} color={theme.colors.primary} />}
            label="License & Privacy"
            onPress={() => navigate("/license-privacy")}
            textColor={theme.colors.text}
          />
          <SidebarItem
            icon={<Ionicons name="person-outline" size={22} color={theme.colors.primary} />}
            label="Account Settings"
            onPress={() => navigate("/account-settings")}
            textColor={theme.colors.text}
          />
        </View>

        {/* Divider */}
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

        {/* Dark Mode Toggle */}
        <View style={styles.toggleRow}>
          <Ionicons
            name={theme.isDark ? "moon" : "sunny-outline"}
            size={22}
            color={theme.isDark ? "#60A5FA" : "#F59E0B"}
          />
          <Text style={[styles.itemLabel, { color: theme.colors.text, flex: 1, marginLeft: 14 }]}>
            Dark Mode
          </Text>
          <Switch
            value={theme.isDark}
            onValueChange={toggleDark}
            trackColor={{ false: "#E5E7EB", true: "#3B82F6" }}
            thumbColor={theme.isDark ? "#FFFFFF" : "#F3F4F6"}
          />
        </View>

        {/* Divider */}
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

        {/* Logout */}
        <TouchableOpacity style={styles.item} onPress={handleLogout}>
          <View style={styles.itemLeft}>
            <Ionicons name="log-out-outline" size={22} color="#EF4444" />
            <Text style={[styles.itemLabel, { color: "#EF4444" }]}>Logout</Text>
          </View>
        </TouchableOpacity>

        {/* Footer */}
        <Text style={[styles.footer, { color: theme.colors.subtext }]}>
          Lumina v1.0 · WAEC & JAMB Prep
        </Text>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  drawer: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: SIDEBAR_WIDTH,
    elevation: 20,
    shadowColor: "#000",
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 55,
    paddingBottom: 20,
    gap: 10,
  },
  drawerTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 1,
  },
  paymentBanner: {
    flexDirection: "row",
    alignItems: "center",
    margin: 14,
    padding: 14,
    borderRadius: 14,
  },
  paymentLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  paymentStatus: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 2,
  },
  payBadge: {
    backgroundColor: "#F59E0B",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  payBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  navSection: {
    paddingHorizontal: 6,
    paddingTop: 6,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    marginHorizontal: 8,
    marginVertical: 2,
  },
  itemLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  itemLabel: {
    fontSize: 15,
    fontWeight: "600",
    marginLeft: 14,
  },
  divider: {
    height: 1,
    marginHorizontal: 20,
    marginVertical: 8,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 11,
  },
});
