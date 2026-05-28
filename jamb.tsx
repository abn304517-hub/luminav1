// app/tests/jamb.tsx — JAMB Subject Selection Screen
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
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

interface JambSubject {
  name: string;
  icon: string;
  color: string;
  category: string;
}

const JAMB_SUBJECTS: JambSubject[] = [
  // Core
  { name: "English", icon: "book-open", color: "#F59E0B", category: "Core / Compulsory" },
  // Sciences
  { name: "Mathematics", icon: "square-root-alt", color: "#DC2626", category: "Sciences & Mathematics" },
  { name: "Physics", icon: "atom", color: "#1D4ED8", category: "Sciences & Mathematics" },
  { name: "Chemistry", icon: "flask", color: "#7C3AED", category: "Sciences & Mathematics" },
  { name: "Biology", icon: "leaf", color: "#059669", category: "Sciences & Mathematics" },
  { name: "Agriculture", icon: "seedling", color: "#65A30D", category: "Sciences & Mathematics" },
  // Commercial
  { name: "Economics", icon: "chart-bar", color: "#0EA5E9", category: "Commercial" },
  { name: "Commerce", icon: "store", color: "#4F46E5", category: "Commercial" },
  { name: "Accounting", icon: "calculator", color: "#0369A1", category: "Commercial" },
  // Humanities
  { name: "Government", icon: "landmark", color: "#0F766E", category: "Humanities & Arts" },
  { name: "Literature", icon: "feather-alt", color: "#D97706", category: "Humanities & Arts" },
  { name: "Geography", icon: "globe-africa", color: "#B45309", category: "Humanities & Arts" },
  { name: "History", icon: "scroll", color: "#92400E", category: "Humanities & Arts" },
  { name: "CRS", icon: "bible", color: "#BE185D", category: "Religious Studies" },
  { name: "IRS", icon: "mosque", color: "#7C3AED", category: "Religious Studies" },
  // Languages
  { name: "French", icon: "language", color: "#2563EB", category: "Languages" },
  { name: "Hausa", icon: "language", color: "#CA8A04", category: "Languages" },
  { name: "Igbo", icon: "language", color: "#16A34A", category: "Languages" },
  { name: "Yoruba", icon: "language", color: "#DC2626", category: "Languages" },
  { name: "Arabic", icon: "language", color: "#9333EA", category: "Languages" },
  // Others
  { name: "Music", icon: "music", color: "#DB2777", category: "Others" },
  { name: "Home Economics", icon: "home", color: "#EA580C", category: "Others" },
  { name: "Civic Education", icon: "users", color: "#0891B2", category: "Others" },
];

const CATEGORIES = [
  "Core / Compulsory",
  "Sciences & Mathematics",
  "Commercial",
  "Humanities & Arts",
  "Religious Studies",
  "Languages",
  "Others",
];

export default function JambSubjects() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams();
  const { theme } = useTheme();
  const c = theme.colors;

  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  const toggleSubject = (subject: string) => {
    if (selectedSubjects.includes(subject)) {
      setSelectedSubjects(selectedSubjects.filter((s) => s !== subject));
    } else {
      setSelectedSubjects([...selectedSubjects, subject]);
    }
  };

  const handleContinue = () => {
    if (selectedSubjects.length < 1) {
      Alert.alert("No Subjects", "Please select at least one subject to continue.");
      return;
    }

    router.push({
      pathname: "/tests/jambSetup",
      params: {
        subjects: JSON.stringify(selectedSubjects),
        studentId: studentId as string,
      },
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="JAMB Mode" onBurgerPress={() => {}} showBack />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Hero Banner */}
        <View style={[styles.hero, { backgroundColor: c.primary }]}>
          <FontAwesome5 name="graduation-cap" size={36} color="#F59E0B" />
          <Text style={styles.heroTitle}>UTME Subject Selection</Text>
          <Text style={styles.heroSub}>
            Select your subjects. English is compulsory. Adaptive Mode requires exactly 4 subjects.
          </Text>
        </View>

        {/* Counter Badge */}
        <View style={[styles.counterBadge, { backgroundColor: c.card, borderColor: c.border }]}>
          <Ionicons name="checkmark-circle" size={20} color={selectedSubjects.length > 0 ? c.primary : c.subtext} />
          <Text style={[styles.counterText, { color: c.text }]}>
            <Text style={{ color: c.primary, fontWeight: "800" }}>{selectedSubjects.length}</Text>
            {" "}subject{selectedSubjects.length !== 1 ? "s" : ""} selected
          </Text>
          {!selectedSubjects.includes("English") && selectedSubjects.length > 0 && (
            <View style={[styles.warningPill, { backgroundColor: "#FEF3C7", borderColor: "#F59E0B" }]}>
              <Ionicons name="warning" size={11} color="#D97706" />
              <Text style={styles.warningText}>English recommended</Text>
            </View>
          )}
        </View>

        {/* Subjects by Category */}
        {CATEGORIES.map((category) => {
          const subjects = JAMB_SUBJECTS.filter((s) => s.category === category);
          return (
            <View key={category}>
              <Text style={[styles.categoryLabel, { color: c.subtext }]}>{category}</Text>
              <View style={styles.grid}>
                {subjects.map((subject) => {
                  const selected = selectedSubjects.includes(subject.name);
                  return (
                    <TouchableOpacity
                      key={subject.name}
                      style={[
                        styles.card,
                        { backgroundColor: c.card, borderColor: c.border },
                        selected && { backgroundColor: c.primary + "18", borderColor: c.primary, borderWidth: 2 },
                      ]}
                      onPress={() => toggleSubject(subject.name)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.iconBg, { backgroundColor: selected ? c.primary : subject.color }]}>
                        <FontAwesome5 name={subject.icon as any} size={22} color="#FFFFFF" />
                      </View>
                      <Text
                        style={[styles.cardName, { color: selected ? c.primary : c.text }]}
                        numberOfLines={2}
                      >
                        {subject.name}
                      </Text>
                      {selected && (
                        <View style={[styles.checkMark, { backgroundColor: c.primary }]}>
                          <Ionicons name="checkmark" size={10} color="#fff" />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueBtn,
            { backgroundColor: c.primary, opacity: selectedSubjects.length === 0 ? 0.5 : 1 },
          ]}
          onPress={handleContinue}
          disabled={selectedSubjects.length === 0}
        >
          <FontAwesome5 name="arrow-right" size={16} color="#fff" />
          <Text style={styles.continueBtnText}>Continue to Setup</Text>
        </TouchableOpacity>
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
    marginBottom: 16,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  heroSub: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  counterBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    flexWrap: "wrap",
  },
  counterText: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  warningPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  warningText: { color: "#D97706", fontSize: 10, fontWeight: "700" },
  categoryLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 4,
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
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
    gap: 6,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    position: "relative",
  },
  iconBg: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  cardName: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 16,
  },
  checkMark: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },
  continueBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 18,
    borderRadius: 16,
    marginTop: 6,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },
  continueBtnText: { color: "#fff", fontSize: 17, fontWeight: "800" },
});
