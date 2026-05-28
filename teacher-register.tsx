// app/teacher-register.tsx — Teacher Sign Up (School-scoped)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import bcrypt from "react-native-bcrypt";
import { useRouter } from "expo-router";
import {
  collection, doc, getDoc, getDocs, query,
  serverTimestamp, setDoc, where,
} from "firebase/firestore";
import { useState } from "react";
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

export default function TeacherRegister() {
  const router = useRouter();

  const [schoolId, setSchoolId] = useState("");
  const [schoolName, setSchoolName] = useState<string | null>(null); // fetched from Firestore
  const [schoolVerified, setSchoolVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  // ── Step 1: Verify School ID ───────────────────────────────────────────────
  const verifySchool = async () => {
    if (!schoolId.trim()) {
      Alert.alert("Error", "Please enter your School ID.");
      return;
    }
    setVerifying(true);
    try {
      const trimmedId = schoolId.trim().toUpperCase();

      // Try 1: Fetch school by document ID (e.g., doc ID is "LUM123")
      const schoolDocRef = doc(firestore, "schools", trimmedId);
      const schoolDocSnap = await getDoc(schoolDocRef);

      let schoolData: Record<string, any> | null = null;

      if (schoolDocSnap.exists()) {
        schoolData = schoolDocSnap.data();
      } else {
        // Try 2: Fallback — query by a "schoolId" field
        const snap = await getDocs(
          query(collection(firestore, "schools"), where("schoolId", "==", trimmedId))
        );
        if (!snap.empty) {
          schoolData = snap.docs[0].data();
        }
      }

      if (!schoolData) {
        Alert.alert(
          "School Not Found",
          `No school with ID "${trimmedId}" exists.\n\nContact your school administrator for the correct School ID.`
        );
        setSchoolVerified(false);
        setSchoolName(null);
        return;
      }

      setSchoolId(trimmedId);
      setSchoolName(schoolData.name || schoolData.schoolName || trimmedId);
      setSchoolVerified(true);
    } catch (e) {
      Alert.alert("Error", "Failed to verify school. Check your connection.");
    } finally {
      setVerifying(false);
    }
  };

  // ── Step 2: Register Teacher ───────────────────────────────────────────────
  const handleRegister = async () => {
    if (!schoolVerified) {
      Alert.alert("Error", "Please verify your School ID first.");
      return;
    }
    if (!name.trim()) {
      Alert.alert("Error", "Full name is required.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      Alert.alert("Error", "Please enter a valid email address.");
      return;
    }
    if (!password || password.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert("Error", "Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      // Check email not already registered for this school
      const existing = await getDocs(
        query(
          collection(firestore, "teachers"),
          where("email", "==", email.trim().toLowerCase()),
          where("schoolId", "==", schoolId)
        )
      );
      if (!existing.empty) {
        Alert.alert("Error", "An account with this email already exists for this school.");
        return;
      }

      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(password, salt);

      const teacherRef = doc(collection(firestore, "teachers"));
      const teacherId = teacherRef.id;

      await setDoc(teacherRef, {
        teacherId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        schoolId,                         // ← scoped to school
        schoolName: schoolName || schoolId,
        subject: subject.trim() || null,
        passwordHash,
        createdAt: serverTimestamp(),
      });

      await AsyncStorage.setItem("teacherId", teacherId);
      await AsyncStorage.setItem("teacherSchoolId", schoolId);

      Alert.alert(
        "Account Created! 🎉",
        `Welcome, ${name.trim()}!\nSchool: ${schoolName}\n\nYou can now access your Teacher Dashboard.`,
        [
          {
            text: "Go to Dashboard",
            onPress: () =>
              router.replace(`/teacherDashboard?teacherId=${teacherId}` as any),
          },
        ]
      );
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Image source={require("../Lumina-logo.jpg")} style={styles.logo} resizeMode="contain" />

        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color="#1E3A8A" />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Teacher Sign Up</Text>
            <Text style={styles.subtitle}>Create your Lumina educator account</Text>
          </View>
        </View>

        {/* ── STEP 1: School ID ── */}
        <View style={[styles.stepCard, schoolVerified && styles.stepCardVerified]}>
          <View style={styles.stepHeader}>
            <View style={[styles.stepBadge, { backgroundColor: schoolVerified ? "#059669" : "#1E3A8A" }]}>
              {schoolVerified
                ? <Ionicons name="checkmark" size={13} color="#fff" />
                : <Text style={styles.stepBadgeText}>1</Text>
              }
            </View>
            <Text style={[styles.stepTitle, { color: schoolVerified ? "#059669" : "#1E3A8A" }]}>
              {schoolVerified ? `School Verified ✓` : "Verify Your School"}
            </Text>
          </View>

          {schoolVerified ? (
            <View style={styles.verifiedSchoolBox}>
              <Ionicons name="business" size={18} color="#059669" />
              <View style={{ flex: 1 }}>
                <Text style={styles.verifiedSchoolName}>{schoolName}</Text>
                <Text style={styles.verifiedSchoolId}>School ID: {schoolId}</Text>
              </View>
              <TouchableOpacity
                onPress={() => { setSchoolVerified(false); setSchoolName(null); setSchoolId(""); }}
              >
                <Text style={{ fontSize: 11, color: "#64748B", fontWeight: "600" }}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.stepNote}>
                Enter the School ID given to you by your school administrator.
              </Text>
              <View style={styles.schoolInputRow}>
                <View style={[styles.inputWrapper, { flex: 1, marginBottom: 0 }]}>
                  <Ionicons name="business-outline" size={17} color="#64748B" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. SCH-LAGOS-001"
                    placeholderTextColor="#94A3B8"
                    value={schoolId}
                    onChangeText={(v) => setSchoolId(v.toUpperCase())}
                    autoCapitalize="characters"
                  />
                </View>
                <TouchableOpacity
                  style={[styles.verifyBtn, verifying && { opacity: 0.7 }]}
                  onPress={verifySchool}
                  disabled={verifying}
                >
                  <Text style={styles.verifyBtnText}>{verifying ? "..." : "Verify"}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>

        {/* ── STEP 2: Account Details (only shows after school verified) ── */}
        {schoolVerified && (
          <View style={styles.stepCard}>
            <View style={styles.stepHeader}>
              <View style={[styles.stepBadge, { backgroundColor: "#1E3A8A" }]}>
                <Text style={styles.stepBadgeText}>2</Text>
              </View>
              <Text style={[styles.stepTitle, { color: "#1E3A8A" }]}>Your Account Details</Text>
            </View>

            {/* Full Name */}
            <Text style={styles.label}>Full Name *</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={17} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. Mr. John Smith"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>

            {/* Email */}
            <Text style={styles.label}>Email Address *</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={17} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="teacher@school.com"
                placeholderTextColor="#94A3B8"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            {/* Subject */}
            <Text style={styles.label}>Subject Taught <Text style={styles.optional}>(optional)</Text></Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="book-outline" size={17} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. Mathematics, Physics"
                placeholderTextColor="#94A3B8"
                value={subject}
                onChangeText={setSubject}
                autoCapitalize="words"
              />
            </View>

            {/* Password */}
            <Text style={styles.label}>Password * <Text style={styles.optional}>(min. 6 characters)</Text></Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={17} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Create a strong password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword((p) => !p)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={17} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Confirm Password */}
            <Text style={styles.label}>Confirm Password *</Text>
            <View style={[
              styles.inputWrapper,
              confirmPassword.length > 0 && {
                borderColor: confirmPassword === password ? "#059669" : "#EF4444"
              }
            ]}>
              <Ionicons name="shield-checkmark-outline" size={17} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Re-enter your password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showConfirm}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
              <TouchableOpacity onPress={() => setShowConfirm((p) => !p)} style={styles.eyeBtn}>
                <Ionicons name={showConfirm ? "eye-off-outline" : "eye-outline"} size={17} color="#64748B" />
              </TouchableOpacity>
              {confirmPassword.length > 0 && (
                <Ionicons
                  name={confirmPassword === password ? "checkmark-circle" : "close-circle"}
                  size={17}
                  color={confirmPassword === password ? "#059669" : "#EF4444"}
                  style={{ marginLeft: 4 }}
                />
              )}
            </View>

            {/* Register Button */}
            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.7 }]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <Text style={styles.buttonText}>Creating account...</Text>
              ) : (
                <>
                  <FontAwesome5 name="chalkboard-teacher" size={14} color="#fff" />
                  <Text style={styles.buttonText}>Create Teacher Account</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity onPress={() => router.push("/login")} style={styles.linkRow}>
          <Text style={styles.linkText}>
            Already have an account? <Text style={styles.linkBold}>Sign In →</Text>
          </Text>
        </TouchableOpacity>

        <View style={styles.noteBox}>
          <Ionicons name="information-circle-outline" size={14} color="#1D4ED8" />
          <Text style={styles.noteText}>
            Your School ID links you to your school's students and data. Only students registered with the same School ID will appear in your dashboard.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F7F8FC" },
  scroll: { flexGrow: 1, padding: 24, paddingTop: 50, paddingBottom: 40 },
  logo: { width: 150, height: 55, alignSelf: "center", marginBottom: 20 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 20 },
  backBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: "#E8EEF8", justifyContent: "center", alignItems: "center", marginTop: 2,
  },
  title: { fontSize: 22, fontWeight: "800", color: "#1E3A8A" },
  subtitle: { fontSize: 12, color: "#64748B", marginTop: 2, fontWeight: "500" },
  stepCard: {
    backgroundColor: "#fff", borderRadius: 18, padding: 16,
    borderWidth: 1.5, borderColor: "#E2E8F0", marginBottom: 14,
    elevation: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3,
  },
  stepCardVerified: { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" },
  stepHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  stepBadge: {
    width: 24, height: 24, borderRadius: 12,
    justifyContent: "center", alignItems: "center",
  },
  stepBadgeText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  stepTitle: { fontSize: 14, fontWeight: "800" },
  stepNote: { fontSize: 12, color: "#64748B", marginBottom: 10, lineHeight: 18 },
  schoolInputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  verifyBtn: {
    backgroundColor: "#1E3A8A", borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13,
  },
  verifyBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  verifiedSchoolBox: { flexDirection: "row", alignItems: "center", gap: 10 },
  verifiedSchoolName: { fontSize: 14, fontWeight: "700", color: "#065F46" },
  verifiedSchoolId: { fontSize: 11, color: "#059669", fontWeight: "600" },
  label: { fontSize: 12, fontWeight: "700", color: "#475569", marginBottom: 6, marginLeft: 2 },
  optional: { fontWeight: "500", color: "#94A3B8" },
  inputWrapper: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#fff",
    borderWidth: 1.5, borderColor: "#E2E8F0", borderRadius: 14,
    paddingHorizontal: 14, marginBottom: 14,
    elevation: 1, shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, paddingVertical: 13, fontSize: 14, color: "#0F172A" },
  eyeBtn: { paddingLeft: 8 },
  button: {
    backgroundColor: "#1E3A8A", borderRadius: 16, paddingVertical: 15,
    alignItems: "center", flexDirection: "row", justifyContent: "center",
    gap: 10, marginTop: 6, elevation: 4,
    shadowColor: "#1E3A8A", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35, shadowRadius: 8,
  },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  linkRow: { marginTop: 16, alignItems: "center" },
  linkText: { color: "#64748B", fontSize: 14 },
  linkBold: { color: "#1E3A8A", fontWeight: "800" },
  noteBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: "#EFF6FF", borderRadius: 12, padding: 12,
    marginTop: 16, borderWidth: 1, borderColor: "#BFDBFE",
  },
  noteText: { fontSize: 12, color: "#1E40AF", lineHeight: 18, flex: 1 },
});
