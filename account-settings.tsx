// app/account-settings.tsx
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import bcrypt from "react-native-bcrypt";
import { useRouter } from "expo-router";
import { collection, getDocs, query, updateDoc, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "./components/Header";
import { useTheme } from "./utils/ThemeContext";
import { firestore } from "./utils/firebase";

bcrypt.setRandomFallback((len: number) => {
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf);
});

export default function AccountSettings() {
  const { theme, toggleDark } = useTheme();
  const router = useRouter();

  const [student, setStudent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPwSection, setShowPwSection] = useState(false);

  useEffect(() => {
    (async () => {
      const sid = await AsyncStorage.getItem("studentId");
      if (!sid) { setLoading(false); return; }

      const q = query(collection(firestore, "students"), where("studentId", "==", sid));
      const snap = await getDocs(q);
      if (!snap.empty) setStudent(snap.docs[0].data());
      setLoading(false);
    })();
  }, []);

  const handleChangePassword = async () => {
    if (!newPw || !confirmPw || !currentPw) {
      Alert.alert("Error", "All password fields are required.");
      return;
    }
    if (newPw !== confirmPw) {
      Alert.alert("Error", "New passwords do not match.");
      return;
    }
    if (newPw.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters.");
      return;
    }

    const isValid = bcrypt.compareSync(currentPw, student.passwordHash);
    if (!isValid) {
      Alert.alert("Error", "Current password is incorrect.");
      return;
    }

    setSaving(true);
    try {
      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync(newPw, salt);

      const q = query(collection(firestore, "students"), where("studentId", "==", student.studentId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        await updateDoc(snap.docs[0].ref, { passwordHash: hash });
      }

      Alert.alert("Success", "Password updated successfully.");
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      setShowPwSection(false);
    } catch (e) {
      Alert.alert("Error", "Failed to update password.");
    } finally {
      setSaving(false);
    }
  };

  const c = theme.colors;

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <Header title="Account Settings" onBurgerPress={() => {}} showBack />
        <View style={styles.center}>
          <Text style={{ color: c.text }}>Loading...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="Account Settings" onBurgerPress={() => {}} showBack />
      <ScrollView contentContainerStyle={styles.content}>

        {/* Profile Card */}
        <View style={[styles.profileCard, { backgroundColor: c.primary }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {student?.firstName?.[0]?.toUpperCase() || "?"}
            </Text>
          </View>
          <Text style={styles.profileName}>
            {student?.firstName} {student?.surname}
          </Text>
          <Text style={styles.profileId}>
            ID: {student?.studentId?.slice(0, 16)}...
          </Text>
        </View>

        {/* Info Fields */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.cardTitle, { color: c.primary }]}>Account Info</Text>
          {[
            { label: "First Name", value: student?.firstName },
            { label: "Surname", value: student?.surname },
            { label: "School ID", value: student?.schoolId || "Not set" },
            { label: "Payment Status", value: student?.paymentStatus || "—" },
          ].map((row) => (
            <View key={row.label} style={[styles.infoRow, { borderBottomColor: c.border }]}>
              <Text style={[styles.infoLabel, { color: c.subtext }]}>{row.label}</Text>
              <Text style={[styles.infoValue, { color: c.text }]}>{row.value}</Text>
            </View>
          ))}
        </View>

        {/* Dark Mode */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.cardTitle, { color: c.primary }]}>Preferences</Text>
          <View style={styles.toggleRow}>
            <Ionicons
              name={theme.isDark ? "moon" : "sunny-outline"}
              size={22}
              color={theme.isDark ? "#60A5FA" : "#F59E0B"}
            />
            <Text style={[styles.toggleLabel, { color: c.text }]}>Dark Mode</Text>
            <Switch
              value={theme.isDark}
              onValueChange={toggleDark}
              trackColor={{ false: "#E5E7EB", true: "#3B82F6" }}
              thumbColor={theme.isDark ? "#FFFFFF" : "#F3F4F6"}
            />
          </View>
        </View>

        {/* Change Password */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <TouchableOpacity
            style={styles.pwHeaderRow}
            onPress={() => setShowPwSection((v) => !v)}
          >
            <Text style={[styles.cardTitle, { color: c.primary }]}>Change Password</Text>
            <Ionicons
              name={showPwSection ? "chevron-up" : "chevron-down"}
              size={18}
              color={c.primary}
            />
          </TouchableOpacity>

          {showPwSection && (
            <View>
              {[
                { label: "Current Password", val: currentPw, set: setCurrentPw },
                { label: "New Password", val: newPw, set: setNewPw },
                { label: "Confirm New Password", val: confirmPw, set: setConfirmPw },
              ].map((f) => (
                <TextInput
                  key={f.label}
                  placeholder={f.label}
                  placeholderTextColor={c.subtext}
                  secureTextEntry
                  style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.background }]}
                  value={f.val}
                  onChangeText={f.set}
                />
              ))}
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: c.primary, opacity: saving ? 0.6 : 1 }]}
                onPress={handleChangePassword}
                disabled={saving}
              >
                <Text style={styles.btnText}>{saving ? "Saving..." : "Update Password"}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Logout */}
        <TouchableOpacity
          style={[styles.logoutBtn, { borderColor: "#EF4444" }]}
          onPress={async () => {
            await AsyncStorage.removeItem("studentId");
            router.replace("/login");
          }}
        >
          <Ionicons name="log-out-outline" size={20} color="#EF4444" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 16, paddingBottom: 50 },
  profileCard: {
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
    elevation: 4,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  avatarText: { color: "#fff", fontSize: 30, fontWeight: "800" },
  profileName: { color: "#fff", fontSize: 20, fontWeight: "700" },
  profileId: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 11,
    fontFamily: "monospace",
  },
  card: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  infoLabel: { fontSize: 13, fontWeight: "500" },
  infoValue: { fontSize: 13, fontWeight: "700" },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  toggleLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
  pwHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
    fontSize: 14,
  },
  btn: {
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 14,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    marginTop: 6,
  },
  logoutText: { color: "#EF4444", fontWeight: "700", fontSize: 15 },
});
