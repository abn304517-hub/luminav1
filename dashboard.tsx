// app/dashboard.tsx
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import { useTheme } from "./utils/ThemeContext";
import { firestore } from "./utils/firebase";

interface DashboardStats {
  topScore: string;
  studyTime: string;
  testsTaken: string;
}

interface Student {
  firstName: string;
  surname: string;
  studentId: string;
  paymentStatus: "PAID" | "UNPAID";
  schoolId?: string;
}

const EXAM_CARDS = [
  {
    key: "waec",
    icon: "book-open",
    label: "WAEC Practice",
    subtitle: "WASSCE Exam Module",
    color: "#1E3A8A",
    path: "/tests/waec",
  },
  {
    key: "jamb",
    icon: "graduation-cap",
    label: "JAMB Practice",
    subtitle: "UTME Exam Module",
    color: "#1E3A8A",
    path: "/tests/jamb",
  },
  {
    key: "progress",
    icon: "chart-line",
    label: "Performance",
    subtitle: "Track your progress",
    color: "#1E3A8A",
    path: "/tests/progress",
  },
  {
    key: "past",
    icon: "clipboard-list",
    label: "Past Results",
    subtitle: "Review history",
    color: "#1E3A8A",
    path: "/tests/past",
  },
];

export default function Dashboard() {
  const { studentId: paramId } = useLocalSearchParams();
  const router = useRouter();
  const { theme } = useTheme();

  const [student, setStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stats, setStats] = useState<DashboardStats>({
    topScore: "—",
    studyTime: "—",
    testsTaken: "—",
  });

  const resolveStudentId = useCallback(async (): Promise<string | null> => {
    if (paramId) return paramId as string;
    return AsyncStorage.getItem("studentId");
  }, [paramId]);

  const loadStats = useCallback(async (sid: string) => {
    try {
      // ── Top Score & Tests Taken from pastResults ──────────────────────────
      const pastRaw = await AsyncStorage.getItem(`pastResults_${sid}`);
      let topScore = "—";
      let testsTaken = "—";
      if (pastRaw) {
        const past: any[] = JSON.parse(pastRaw);
        testsTaken = past.length.toString();
        if (past.length > 0) {
          const best = Math.max(...past.map((p) => typeof p.score === "number" ? p.score : 0));
          topScore = `${best}%`;
        }
      }

      // ── Study Time from lumina_study_plan ─────────────────────────────────
      const planRaw = await AsyncStorage.getItem("lumina_study_plan");
      let studyTime = "—";
      if (planRaw) {
        const plan: any[] = JSON.parse(planRaw);
        studyTime = `${plan.length} sessions`;
      }

      setStats({ topScore, studyTime, testsTaken });
    } catch (e) {
      console.warn("Stats load error:", e);
    }
  }, []);

  const fetchStudent = useCallback(async () => {
    const sid = await resolveStudentId();
    if (!sid) {
      console.error("No studentId found");
      setLoading(false);
      return;
    }

    try {
      const q = query(
        collection(firestore, "students"),
        where("studentId", "==", sid)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        Alert.alert("Error", "Student not found!");
        setLoading(false);
        return;
      }

      const data = snap.docs[0].data() as Student;
      setStudent(data);
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to load student data!");
    } finally {
      setLoading(false);
    }
  }, [resolveStudentId]);

  useEffect(() => {
    fetchStudent();
  }, [fetchStudent]);

  useEffect(() => {
    resolveStudentId().then((sid) => { if (sid) loadStats(sid); });
  }, [resolveStudentId, loadStats]);

  const handleCardPress = (path: string) => {
    if (!student) return;
    if (student.paymentStatus !== "PAID") {
      Alert.alert(
        "Subscription Required",
        "Please complete your payment to access this feature.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Pay Now →", onPress: () => router.push("/payment" as any) },
        ]
      );
      return;
    }
    router.push({
      pathname: path as any,
      params: { studentId: student.studentId },
    });
  };

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.loadingContainer]}>
          <FontAwesome5 name="bolt" size={36} color={theme.colors.highlight} />
          <Text style={[styles.loadingText, { color: theme.colors.primary }]}>
            Loading your dashboard...
          </Text>
        </View>
      </View>
    );
  }

  if (!student) {
    return (
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.text, textAlign: "center", marginTop: 100 }}>
          Session expired. Please log in again.
        </Text>
        <TouchableOpacity onPress={() => router.replace("/login")}>
          <Text style={{ color: theme.colors.primary, textAlign: "center", marginTop: 12 }}>
            Go to Login
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isPaid = student.paymentStatus === "PAID";

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Header onBurgerPress={() => setSidebarOpen(true)} title="Dashboard" />

      <Sidebar
        visible={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        paymentStatus={student.paymentStatus}
        studentId={student.studentId}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Payment Banner */}
        {!isPaid && (
          <TouchableOpacity
            style={styles.payBanner}
            onPress={() => router.push("/payment" as any)}
          >
            <Ionicons name="warning" size={18} color="#92400E" />
            <Text style={styles.payBannerText}>
              Your subscription is inactive.{" "}
              <Text style={styles.payBannerLink}>Tap to subscribe →</Text>
            </Text>
          </TouchableOpacity>
        )}

        {/* Welcome Section */}
        <View style={[styles.welcomeCard, { backgroundColor: theme.colors.primary }]}>
          <View>
            <Text style={styles.welcomeGreeting}>Welcome back 👋</Text>
            <Text style={styles.welcomeName}>{student.firstName} {student.surname}</Text>
            <Text style={styles.welcomeId}>ID: {student.studentId.slice(0, 12)}...</Text>
          </View>
          <View style={styles.statusPill}>
            <View style={[
              styles.statusDot,
              { backgroundColor: isPaid ? "#4ADE80" : "#F59E0B" }
            ]} />
            <Text style={styles.statusText}>{isPaid ? "Active" : "Inactive"}</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          {[
            { icon: "trophy", label: "Top Score", value: stats.topScore, onPress: undefined },
            {
              icon: "calendar-alt",
              label: "Study Plan",
              value: stats.studyTime,
              onPress: stats.studyTime === "—"
                ? () => Alert.alert(
                    "No Study Plan",
                    "You have not uploaded a study plan yet. Would you like to upload one now?",
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Go to Study Plan", onPress: () => router.push("/study-plan" as any) },
                    ]
                  )
                : undefined,
            },
            { icon: "tasks", label: "Tests Taken", value: stats.testsTaken, onPress: undefined },
          ].map((stat) => (
            <TouchableOpacity
              key={stat.label}
              style={[styles.statCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
              onPress={stat.onPress}
              activeOpacity={stat.onPress ? 0.7 : 1}
            >
              <FontAwesome5 name={stat.icon as any} size={18} color={theme.colors.highlight} />
              <Text style={[styles.statValue, { color: theme.colors.text }]}>{stat.value}</Text>
              <Text style={[styles.statLabel, { color: theme.colors.subtext }]}>{stat.label}</Text>
              {stat.onPress && stat.value === "—" && (
                <FontAwesome5 name="plus-circle" size={10} color={theme.colors.primary} style={{ marginTop: 2 }} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* Exam Cards */}
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
          Exam Modules
        </Text>
        <View style={styles.grid}>
          {EXAM_CARDS.map((card) => (
            <TouchableOpacity
              key={card.key}
              style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
              onPress={() => handleCardPress(card.path)}
            >
              <View style={[styles.cardIconBg, { backgroundColor: theme.colors.primary + "18" }]}>
                <FontAwesome5 name={card.icon as any} size={28} color={theme.colors.primary} />
              </View>
              <Text style={[styles.cardLabel, { color: theme.colors.text }]}>{card.label}</Text>
              <Text style={[styles.cardSub, { color: theme.colors.subtext }]}>{card.subtitle}</Text>
              {!isPaid && (
                <View style={styles.lockBadge}>
                  <Ionicons name="lock-closed" size={11} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: "600",
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  payBanner: {
    backgroundColor: "#FEF3C7",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#F59E0B",
  },
  payBannerText: {
    color: "#92400E",
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  payBannerLink: {
    color: "#D97706",
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  welcomeCard: {
    borderRadius: 20,
    padding: 22,
    marginBottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    elevation: 4,
    shadowColor: "#1E3A8A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  welcomeGreeting: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    fontWeight: "500",
  },
  welcomeName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 2,
  },
  welcomeId: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 11,
    marginTop: 4,
    fontFamily: "monospace",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  card: {
    width: "47%",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  cardIconBg: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  cardLabel: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 3,
  },
  cardSub: {
    fontSize: 11,
    fontWeight: "500",
  },
  lockBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "#F59E0B",
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
});
