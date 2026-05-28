// app/login.tsx — Student + Teacher login with role toggle
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import bcrypt from "react-native-bcrypt";
import { useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { firestore } from "./utils/firebase";

bcrypt.setRandomFallback((len: number) => {
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf);
});

type Role = "student" | "teacher";

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [teacherSchoolId, setTeacherSchoolId] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Auto-login if session is already stored
  useEffect(() => {
    const checkStored = async () => {
      const storedId = await AsyncStorage.getItem("studentId");
      if (storedId) {
        router.push(`/dashboard?studentId=${storedId}`);
        return;
      }
      const storedTeacher = await AsyncStorage.getItem("teacherId");
      if (storedTeacher) {
        router.push(`/teacherDashboard?teacherId=${storedTeacher}` as any);
      }
    };
    checkStored();
  }, []);

  // ── Student Login ────────────────────────────────────────────────────────────
  const handleStudentLogin = async () => {
    if (!identifier || !password) {
      Alert.alert("Error", "Student ID and Password are required.");
      return;
    }
    setLoading(true);
    try {
      const cleanedId = identifier.trim();
      const snap = await getDocs(
        query(
          collection(firestore, "students"),
          where("studentId", "==", cleanedId),
        ),
      );
      if (snap.empty) {
        Alert.alert("Error", `Student ID "${cleanedId}" not found.`);
        return;
      }
      const student = snap.docs[0].data();
      if (!bcrypt.compareSync(password, student.passwordHash)) {
        Alert.alert("Error", "Incorrect password.");
        return;
      }
      if (student.paymentStatus !== "PAID") {
        await AsyncStorage.setItem("studentId", student.studentId);
        Alert.alert(
          "Subscription Required",
          "Your account is inactive. Please subscribe to access Lumina.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Pay Now →",
              onPress: () => router.push("/payment" as any),
            },
          ],
        );
        return;
      }
      await AsyncStorage.setItem("studentId", student.studentId);
      router.push(`/dashboard?studentId=${student.studentId}`);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to login.");
    } finally {
      setLoading(false);
    }
  };

  // ── Teacher Login ────────────────────────────────────────────────────────────
  const handleTeacherLogin = async () => {
    if (!teacherSchoolId.trim() || !identifier.trim() || !password) {
      Alert.alert("Error", "School ID, Email, and Password are required.");
      return;
    }
    setLoading(true);
    try {
      // Step 1: Query by email first
      const snap = await getDocs(
        query(
          collection(firestore, "teachers"),
          where("email", "==", identifier.trim().toLowerCase())
        ),
      );
      
      if (snap.empty) {
        Alert.alert("Error", "Teacher account not found for this email address.");
        return;
      }
      
      const teacher = snap.docs[0].data();
      
      // Step 2: Verify School ID matches locally
      if (
        !teacher.schoolId || 
        teacher.schoolId.toUpperCase() !== teacherSchoolId.trim().toUpperCase()
      ) {
        Alert.alert(
          "School ID Error",
          `We found your account, but it doesn't map to School ID: "${teacherSchoolId.trim().toUpperCase()}". Request the exact ID from your admin.`,
        );
        return;
      }

      // Step 3: Verify Password
      if (!bcrypt.compareSync(password, teacher.passwordHash)) {
        Alert.alert("Error", "Incorrect password.");
        return;
      }
      
      await AsyncStorage.setItem("teacherId", teacher.teacherId);
      await AsyncStorage.setItem("teacherSchoolId", teacher.schoolId);
      router.push(`/teacherDashboard?teacherId=${teacher.teacherId}` as any);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to login.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => {
    if (role === "student") handleStudentLogin();
    else handleTeacherLogin();
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Logo */}
        <Image
          source={require("../Lumina-logo.jpg")}
          style={styles.logo}
          resizeMode="contain"
        />

        <Text style={styles.title}>Welcome Back!</Text>
        <Text style={styles.subtitle}>
          Sign in to continue your exam prep journey
        </Text>

        {/* ── Role Toggle ── */}
        <View style={styles.roleRow}>
          <TouchableOpacity
            style={[styles.roleTab, role === "student" && styles.roleTabActive]}
            onPress={() => {
              setRole("student");
              setIdentifier("");
              setPassword("");
              setTeacherSchoolId("");
            }}
          >
            <FontAwesome5
              name="user-graduate"
              size={14}
              color={role === "student" ? "#fff" : "#1E3A8A"}
            />
            <Text
              style={[
                styles.roleTabText,
                role === "student" && styles.roleTabTextActive,
              ]}
            >
              Student
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleTab, role === "teacher" && styles.roleTabActive]}
            onPress={() => {
              setRole("teacher");
              setIdentifier("");
              setPassword("");
              setTeacherSchoolId("");
            }}
          >
            <FontAwesome5
              name="chalkboard-teacher"
              size={14}
              color={role === "teacher" ? "#fff" : "#1E3A8A"}
            />
            <Text
              style={[
                styles.roleTabText,
                role === "teacher" && styles.roleTabTextActive,
              ]}
            >
              Teacher
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Teacher School ID Field ── */}
        {role === "teacher" && (
          <View style={styles.inputWrapper}>
            <Ionicons
              name="business-outline"
              size={18}
              color="#64748B"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="School ID"
              placeholderTextColor="#94A3B8"
              value={teacherSchoolId}
              onChangeText={setTeacherSchoolId}
              autoCapitalize="characters"
            />
          </View>
        )}

        {/* ── Identifier Field ── */}
        <View style={styles.inputWrapper}>
          <Ionicons
            name={role === "student" ? "id-card-outline" : "mail-outline"}
            size={18}
            color="#64748B"
            style={styles.inputIcon}
          />
          <TextInput
            style={styles.input}
            placeholder={role === "student" ? "Student ID" : "Teacher Email"}
            placeholderTextColor="#94A3B8"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            keyboardType={role === "teacher" ? "email-address" : "default"}
          />
        </View>

        {/* ── Password Field ── */}
        <View style={styles.inputWrapper}>
          <Ionicons
            name="lock-closed-outline"
            size={18}
            color="#64748B"
            style={styles.inputIcon}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Password"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity
            onPress={() => setShowPassword((p) => !p)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={showPassword ? "eye-off-outline" : "eye-outline"}
              size={18}
              color="#64748B"
            />
          </TouchableOpacity>
        </View>

        {/* ── Login Button ── */}
        <TouchableOpacity
          style={[styles.button, loading && { opacity: 0.7 }]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <Text style={styles.buttonText}>Signing in...</Text>
          ) : (
            <>
              <Text style={styles.buttonText}>
                {role === "student" ? "Student Login" : "Teacher Login"}
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </>
          )}
        </TouchableOpacity>

        {/* ── Sign Up (students only) ── */}
        {role === "student" && (
          <TouchableOpacity
            onPress={() => router.push("/")}
            style={styles.linkRow}
          >
            <Text style={styles.linkText}>
              Don&apos;t have an account?{" "}
              <Text style={styles.linkBold}>Sign Up →</Text>
            </Text>
          </TouchableOpacity>
        )}

        {role === "teacher" && (
          <View style={{ alignItems: "center", marginTop: 16, gap: 10 }}>
            <TouchableOpacity
              style={styles.registerBtn}
              onPress={() => router.push("/teacher-register" as any)}
            >
              <Text style={styles.registerBtnText}>
                Create Teacher Account →
              </Text>
            </TouchableOpacity>
            <Text style={styles.teacherNote}>
              Already registered? Enter your email above.
            </Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F7F8FC" },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 28,
    paddingTop: 60,
  },
  logo: { width: 180, height: 70, alignSelf: "center", marginBottom: 24 },
  title: { fontSize: 28, fontWeight: "800", color: "#1E3A8A", marginBottom: 6 },
  subtitle: {
    fontSize: 14,
    color: "#64748B",
    marginBottom: 28,
    fontWeight: "500",
  },
  roleRow: {
    flexDirection: "row",
    backgroundColor: "#E8EEF8",
    borderRadius: 14,
    padding: 4,
    marginBottom: 24,
  },
  roleTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  roleTabActive: {
    backgroundColor: "#1E3A8A",
    elevation: 2,
    shadowColor: "#1E3A8A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  roleTabText: { fontSize: 14, fontWeight: "700", color: "#1E3A8A" },
  roleTabTextActive: { color: "#fff" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 14,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, paddingVertical: 14, fontSize: 15, color: "#0F172A" },
  eyeBtn: { paddingLeft: 8 },
  button: {
    backgroundColor: "#1E3A8A",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
    elevation: 4,
    shadowColor: "#1E3A8A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  linkRow: { marginTop: 20, alignItems: "center" },
  linkText: { color: "#64748B", fontSize: 14 },
  linkBold: { color: "#1E3A8A", fontWeight: "800" },
  teacherNote: {
    marginTop: 4,
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 12,
    lineHeight: 18,
  },
  registerBtn: {
    backgroundColor: "#E8EEF8",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderWidth: 1.5,
    borderColor: "#1E3A8A",
  },
  registerBtnText: { color: "#1E3A8A", fontWeight: "800", fontSize: 14 },
});
