// app/tests/waec.tsx — WAEC Subject Selection Screen
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, ScrollView, Text, TouchableOpacity, View } from "react-native";
import Header from "../components/Header";
import { useTheme } from "../utils/ThemeContext";

interface WAECSubject {
  name: string;
  icon: string;
  iconLib: "fa5" | "ionicon" | "material";
  hasPracticals: boolean;
  color: string;
  category: string;
}

const WAEC_SUBJECTS: WAECSubject[] = [
  { name: "Physics", icon: "atom", iconLib: "fa5", hasPracticals: true, color: "#1D4ED8", category: "Sciences" },
  { name: "Chemistry", icon: "flask", iconLib: "fa5", hasPracticals: true, color: "#7C3AED", category: "Sciences" },
  { name: "Biology", icon: "leaf", iconLib: "fa5", hasPracticals: true, color: "#059669", category: "Sciences" },
  { name: "Agricultural Science", icon: "tree", iconLib: "fa5", hasPracticals: true, color: "#65A30D", category: "Sciences" },
  { name: "Mathematics", icon: "square-root-alt", iconLib: "fa5", hasPracticals: false, color: "#DC2626", category: "Mathematics" },
  { name: "Further Mathematics", icon: "infinity", iconLib: "fa5", hasPracticals: false, color: "#991B1B", category: "Mathematics" },
  { name: "English Language", icon: "book-open", iconLib: "fa5", hasPracticals: false, color: "#F59E0B", category: "Arts & Language" },
  { name: "Literature in English", icon: "feather-alt", iconLib: "fa5", hasPracticals: false, color: "#D97706", category: "Arts & Language" },
  { name: "Government", icon: "landmark", iconLib: "fa5", hasPracticals: false, color: "#0F766E", category: "Arts & Language" },
  { name: "Economics", icon: "chart-bar", iconLib: "fa5", hasPracticals: false, color: "#0EA5E9", category: "Social Sciences" },
  { name: "Commerce", icon: "store", iconLib: "fa5", hasPracticals: false, color: "#4F46E5", category: "Social Sciences" },
  { name: "Accounting", icon: "calculator", iconLib: "fa5", hasPracticals: false, color: "#0369A1", category: "Social Sciences" },
  { name: "Geography", icon: "globe-africa", iconLib: "fa5", hasPracticals: false, color: "#B45309", category: "Social Sciences" },
  { name: "C.R.S", icon: "bible", iconLib: "fa5", hasPracticals: false, color: "#BE185D", category: "Religious Studies" },
  { name: "I.R.S", icon: "mosque", iconLib: "fa5", hasPracticals: false, color: "#7C3AED", category: "Religious Studies" },
];

const CATEGORIES = ["Sciences", "Mathematics", "Arts & Language", "Social Sciences", "Religious Studies"];

function SubjectIcon({ subject }: { subject: WAECSubject }) {
  return (
    <FontAwesome5 name={subject.icon as any} size={26} color="#FFFFFF" />
  );
}

export default function WAECSubjectSelect() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams();
  const { theme } = useTheme();
  const c = theme.colors;

  const handleSelect = (subject: WAECSubject) => {
    router.push({
      pathname: "/tests/waecSetup" as any,
      params: { subject: subject.name, studentId, hasPracticals: subject.hasPracticals.toString() },
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="WAEC Mode" onBurgerPress={() => {}} showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: c.primary }]}>
          <FontAwesome5 name="graduation-cap" size={36} color="#F59E0B" />
          <Text style={styles.heroTitle}>WASSCE Exam Mode</Text>
          <Text style={styles.heroSub}>
            Select one subject to configure your exam session
          </Text>
        </View>

        {/* Subjects by Category */}
        {CATEGORIES.map((category) => {
          const subjects = WAEC_SUBJECTS.filter((s) => s.category === category);
          return (
            <View key={category}>
              <Text style={[styles.categoryLabel, { color: c.subtext }]}>{category}</Text>
              <View style={styles.grid}>
                {subjects.map((subject) => (
                  <TouchableOpacity
                    key={subject.name}
                    style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
                    onPress={() => handleSelect(subject)}
                  >
                    <View style={[styles.iconBg, { backgroundColor: subject.color }]}>
                      <SubjectIcon subject={subject} />
                    </View>
                    <Text style={[styles.cardName, { color: c.text }]} numberOfLines={2}>
                      {subject.name}
                    </Text>
                    {subject.hasPracticals && (
                      <View style={styles.practicalTag}>
                        <Ionicons name="flask" size={9} color="#7C3AED" />
                        <Text style={styles.practicalText}>Practicals</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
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
    padding: 26,
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
    elevation: 4,
  },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  heroSub: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  categoryLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  card: {
    width: "31%",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    gap: 8,
    elevation: 2,
  },
  iconBg: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  cardName: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 16,
  },
  practicalTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#EDE9FE",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  practicalText: {
    fontSize: 9,
    fontWeight: "700",
    color: "#7C3AED",
  },
});
