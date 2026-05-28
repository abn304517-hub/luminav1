//index.tsx (sign-in screen) student login page,teachers  checks if school exists and password is correct, then redirects to dashboard
import bcrypt from "react-native-bcrypt";
import { useRouter } from "expo-router";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
} from "react-native";
import { FontAwesome5 } from "@expo/vector-icons";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { firestore } from "./utils/firebase";

bcrypt.setRandomFallback((len: number) => {
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf);
});

export default function SignUpScreen() {
  const router = useRouter();

  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"student" | "teacher">("student");

  const handleSignUp = async () => {
    if (!firstName || !surname || !password) {
      Alert.alert("Error", "First Name, Surname, and Password are required.");
      return;
    }

    try {
      let trimmedId = "";
      if (schoolId) {
        trimmedId = schoolId.trim().toUpperCase();

        // Try 1: Fetch school by document ID (most common — admin saves doc as "LUM123")
        const schoolDocRef = doc(firestore, "schools", trimmedId);
        const schoolDocSnap = await getDoc(schoolDocRef);

        if (!schoolDocSnap.exists()) {
          // Try 2: Fallback — query by a "schoolId" field inside the document
          const schoolQuery = query(
            collection(firestore, "schools"),
            where("schoolId", "==", trimmedId),
          );
          const schoolSnap = await getDocs(schoolQuery);

          if (schoolSnap.empty) {
            Alert.alert(
              "School Not Found",
              `School ID "${trimmedId}" was not found.\n\nPlease double-check the ID given to you by your school or contact your administrator.`
            );
            return;
          }
        }
      }

      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(password, salt);

      const studentRef = doc(collection(firestore, "students"));
      await setDoc(studentRef, {
        firstName,
        surname,
        schoolId: trimmedId || null,
        studentId: studentRef.id,
        passwordHash,
        paymentStatus: "UNPAID",
        progress: {},
        createdAt: serverTimestamp(),
      });

      await AsyncStorage.setItem("studentId", studentRef.id);

      Alert.alert(
        "Success",
        `Account created! Your Student ID: ${studentRef.id}`,
      );

      router.push("/dashboard");
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Failed to create account.");
    }
  };

  return (
    <View style={styles.container}>
      <Image 
        source={require("../Lumina-logo.jpg")} 
        style={styles.logo} 
        resizeMode="contain" 
      />
      
      <Text style={styles.title}>Create Your Account</Text>

      {/* ── Role Toggle ── */}
      <View style={styles.roleRow}>
        <TouchableOpacity
          style={[styles.roleTab, role === "student" && styles.roleTabActive]}
          onPress={() => setRole("student")}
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
          onPress={() => setRole("teacher")}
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

      {role === "teacher" ? (
        <View style={{ alignItems: "center", marginTop: 20 }}>
          <Text style={{ textAlign: "center", color: "#1E3A8A", marginBottom: 20, fontSize: 16, lineHeight: 22 }}>
            Teachers must register with a verified School ID to connect with their students and monitor performance.
          </Text>
          <TouchableOpacity 
            style={[styles.button, { width: "100%" }]} 
            onPress={() => router.push("/teacher-register")}
          >
            <Text style={styles.buttonText}>Start Teacher Registration</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/login")} style={{ marginTop: 20 }}>
            <Text style={styles.link}>Already have an account? Login</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <TextInput
            placeholder="First Name"
            style={styles.input}
            value={firstName}
            onChangeText={setFirstName}
          />
          <TextInput
            placeholder="Surname"
            style={styles.input}
            value={surname}
            onChangeText={setSurname}
          />
          <TextInput
            placeholder="School ID (optional)"
            style={styles.input}
            value={schoolId}
            onChangeText={setSchoolId}
          />
          <TextInput
            placeholder="Password"
            style={styles.input}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity style={styles.button} onPress={handleSignUp}>
            <Text style={styles.buttonText}>Sign Up</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push("/login")}>
            <Text style={styles.link}>Already have an account? Login</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 30,
    backgroundColor: "#F7F6F2",
  },
  logo: {
    width: 200,
    height: 80,
    alignSelf: "center",
    marginBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "left",
    marginBottom: 25,
    color: "#1E3A8A",
  },
  input: {
    borderWidth: 1,
    borderColor: "#2A9D8F",
    padding: 12,
    borderRadius: 10,
    marginBottom: 15,
    backgroundColor: "white",
  },
  button: {
    backgroundColor: "#1E3A8A",
    padding: 15,
    borderRadius: 25,
    alignItems: "center",
    marginBottom: 15,
    marginTop: 10,
  },
  buttonText: { color: "white", fontWeight: "bold", fontSize: 16 },
  link: { textAlign: "center", color: "#2A9D8F", fontWeight: "500" },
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
});