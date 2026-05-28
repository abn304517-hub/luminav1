// app/tests/past.tsx — Past Exam Results
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "../components/Header";
import { useTheme } from "../utils/ThemeContext";

interface PastExam {
  examId: string;
  type: string; // "JAMB" or "WAEC"
  date: string;
  score: number;
  subject?: string;
  mode?: string;
}

function scoreColor(score: number): string {
  if (score >= 70) return "#059669";
  if (score >= 50) return "#F59E0B";
  return "#EF4444";
}

function scoreBg(score: number): string {
  if (score >= 70) return "#D1FAE5";
  if (score >= 50) return "#FEF3C7";
  return "#FEE2E2";
}

function typeColor(type: string): string {
  return type === "JAMB" ? "#1D4ED8" : "#7C3AED";
}

function typeBg(type: string): string {
  return type === "JAMB" ? "#DBEAFE" : "#EDE9FE";
}

export default function Past() {
  const [pastExams, setPastExams] = useState<PastExam[]>([]);
  const [filter, setFilter] = useState<"All" | "JAMB" | "WAEC">("All");
  const router = useRouter();
  const { studentId } = useLocalSearchParams();
  const { theme } = useTheme();
  const c = theme.colors;

  useEffect(() => {
    const loadPastExams = async () => {
      try {
        const stored = await AsyncStorage.getItem(`pastResults_${studentId}`);
        if (!stored) return;
        const parsed: PastExam[] = JSON.parse(stored);
        parsed.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setPastExams(parsed);
      } catch (err) {
        Alert.alert("Error", "Failed to load past results.");
      }
    };
    loadPastExams();
  }, [studentId]);

  const filtered = filter === "All" ? pastExams : pastExams.filter((e) => e.type === filter);

  const topScore = pastExams.length > 0
    ? Math.max(...pastExams.map((e) => e.score))
    : null;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="Past Results" onBurgerPress={() => {}} showBack />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: c.primary }]}>
          <FontAwesome5 name="clipboard-list" size={32} color="#F59E0B" />
          <Text style={styles.heroTitle}>Past Exam Results</Text>
          <Text style={styles.heroSub}>
            {pastExams.length} test{pastExams.length !== 1 ? "s" : ""} taken
            {topScore !== null ? ` · Best: ${topScore}%` : ""}
          </Text>
        </View>

        {/* Filter Tabs */}
        <View style={[styles.filterRow, { backgroundColor: c.card, borderColor: c.border }]}>
          {(["All", "JAMB", "WAEC"] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[
                styles.filterTab,
                filter === tab && { backgroundColor: c.primary },
              ]}
              onPress={() => setFilter(tab)}
            >
              <Text style={[styles.filterTabText, { color: filter === tab ? "#fff" : c.subtext }]}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Empty State */}
        {filtered.length === 0 && (
          <View style={[styles.emptyState, { borderColor: c.border }]}>
            <Ionicons name="document-outline" size={52} color={c.subtext} />
            <Text style={[styles.emptyTitle, { color: c.text }]}>No Results Yet</Text>
            <Text style={[styles.emptyText, { color: c.subtext }]}>
              {filter === "All"
                ? "You haven't taken any tests yet. Start practising!"
                : `No ${filter} tests found.`}
            </Text>
          </View>
        )}

        {/* Results List */}
        {filtered.map((exam, index) => {
          const dateParsed = new Date(exam.date);
          const dateStr = isNaN(dateParsed.getTime())
            ? exam.date
            : dateParsed.toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              });
          const timeStr = isNaN(dateParsed.getTime())
            ? ""
            : dateParsed.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
              });

          const sc = scoreColor(exam.score);
          const bg = scoreBg(exam.score);
          const tc = typeColor(exam.type);
          const tb = typeBg(exam.type);

          return (
            <View key={exam.examId || index} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
              {/* Header Row */}
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  {/* Type Badge */}
                  <View style={[styles.typeBadge, { backgroundColor: tb }]}>
                    <FontAwesome5
                      name={exam.type === "JAMB" ? "graduation-cap" : "book-open"}
                      size={10}
                      color={tc}
                    />
                    <Text style={[styles.typeBadgeText, { color: tc }]}>{exam.type}</Text>
                  </View>
                  {/* Mode Badge */}
                  {exam.mode && (
                    <View style={[styles.modeBadge, { backgroundColor: c.border }]}>
                      <Text style={[styles.modeBadgeText, { color: c.subtext }]}>{exam.mode}</Text>
                    </View>
                  )}
                </View>
                {/* Score Badge */}
                <View style={[styles.scoreBadge, { backgroundColor: bg }]}>
                  <Text style={[styles.scoreValue, { color: sc }]}>{exam.score}%</Text>
                </View>
              </View>

              {/* Subject (if available) */}
              {exam.subject && (
                <Text style={[styles.subjectText, { color: c.text }]}>{exam.subject}</Text>
              )}

              {/* Footer Row */}
              <View style={styles.cardFooter}>
                <View style={styles.footerLeft}>
                  <Ionicons name="calendar-outline" size={13} color={c.subtext} />
                  <Text style={[styles.dateText, { color: c.subtext }]}>{dateStr}</Text>
                </View>
                {timeStr !== "" && (
                  <View style={styles.footerLeft}>
                    <Ionicons name="time-outline" size={13} color={c.subtext} />
                    <Text style={[styles.dateText, { color: c.subtext }]}>{timeStr}</Text>
                  </View>
                )}
                {/* Result label */}
                <View style={[styles.resultLabel, { backgroundColor: bg }]}>
                  <FontAwesome5
                    name={exam.score >= 50 ? "check-circle" : "times-circle"}
                    size={10}
                    color={sc}
                  />
                  <Text style={[styles.resultLabelText, { color: sc }]}>
                    {exam.score >= 70 ? "Excellent" : exam.score >= 50 ? "Passed" : "Failed"}
                  </Text>
                </View>
              </View>

              {/* Score Bar */}
              <View style={[styles.scoreBarBg, { backgroundColor: c.border }]}>
                <View
                  style={[
                    styles.scoreBarFill,
                    { width: `${exam.score}%` as any, backgroundColor: sc },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 50 },
  hero: {
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.8)", fontSize: 13, textAlign: "center" },

  filterRow: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
  },
  filterTabText: { fontSize: 13, fontWeight: "700" },

  emptyState: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 18,
    padding: 44,
    alignItems: "center",
    gap: 12,
    marginTop: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 20 },

  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  cardHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  typeBadgeText: { fontSize: 11, fontWeight: "800" },
  modeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  modeBadgeText: { fontSize: 10, fontWeight: "600" },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  scoreValue: { fontSize: 16, fontWeight: "900" },
  subjectText: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  footerLeft: { flexDirection: "row", alignItems: "center", gap: 4 },
  dateText: { fontSize: 12, fontWeight: "500" },
  resultLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginLeft: "auto",
  },
  resultLabelText: { fontSize: 10, fontWeight: "700" },
  scoreBarBg: { height: 5, borderRadius: 4, overflow: "hidden" },
  scoreBarFill: { height: "100%", borderRadius: 4 },
});
