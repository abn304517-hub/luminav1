// app/study-plan.tsx
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "./components/Header";
import { useTheme } from "./utils/ThemeContext";

interface ScheduleEntry {
  date: string;
  subject: string;
  topic: string;
  duration: string;
}

const DAY_COLORS = ["#1E3A8A", "#2563EB", "#7C3AED", "#DC2626", "#D97706", "#059669", "#0891B2"];

function parseCSV(raw: string): ScheduleEntry[] {
  const lines = raw.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  // Skip header row
  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const dateIdx = header.findIndex((h) => h.includes("date"));
  const subjectIdx = header.findIndex((h) => h.includes("subject"));
  const topicIdx = header.findIndex((h) => h.includes("topic"));
  const durationIdx = header.findIndex((h) => h.includes("duration") || h.includes("time"));

  const entries: ScheduleEntry[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    if (cols.length < 2) continue;
    entries.push({
      date: cols[dateIdx] ?? `Day ${i}`,
      subject: cols[subjectIdx] ?? "—",
      topic: cols[topicIdx] ?? "—",
      duration: cols[durationIdx] ?? "—",
    });
  }
  return entries;
}

function groupByDate(entries: ScheduleEntry[]) {
  const map: Record<string, ScheduleEntry[]> = {};
  entries.forEach((e) => {
    if (!map[e.date]) map[e.date] = [];
    map[e.date].push(e);
  });
  return map;
}

const SAMPLE_NOTE = `Your CSV should have columns:\ndate, subject, topic, duration\n\nExample:\n2026-04-07, Mathematics, Algebra, 2 hours\n2026-04-07, Physics, Mechanics, 1.5 hours\n2026-04-08, English, Comprehension, 1 hour`;

export default function StudyPlan() {
  const { theme } = useTheme();
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("lumina_study_plan").then((raw) => {
      if (raw) setSchedule(JSON.parse(raw));
    });
  }, []);

  const handleUpload = async () => {
    setUploading(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/comma-separated-values", "*/*"],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        setUploading(false);
        return;
      }

      const uri = result.assets[0].uri;
      const raw = await FileSystem.readAsStringAsync(uri, {
        encoding: "utf8" as any,
      });

      const parsed = parseCSV(raw);
      if (parsed.length === 0) {
        Alert.alert("Error", "Could not parse the file. Please check the format.");
        setUploading(false);
        return;
      }

      setSchedule(parsed);
      await AsyncStorage.setItem("lumina_study_plan", JSON.stringify(parsed));
      Alert.alert("Success", `Loaded ${parsed.length} schedule entries.`);
    } catch (e) {
      Alert.alert("Error", "Failed to read file.");
    } finally {
      setUploading(false);
    }
  };

  const clearPlan = async () => {
    Alert.alert("Clear Plan", "Remove your current study plan?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: async () => {
          setSchedule([]);
          await AsyncStorage.removeItem("lumina_study_plan");
        },
      },
    ]);
  };

  const c = theme.colors;
  const grouped = groupByDate(schedule);
  const dates = Object.keys(grouped);

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="Study Plan" onBurgerPress={() => { }} showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: c.primary }]}>
          <MaterialIcons name="event-note" size={38} color="#F59E0B" />
          <Text style={styles.heroTitle}>AI Study Planner</Text>
          <Text style={styles.heroSub}>
            Upload a CSV file to generate your personalised study schedule
          </Text>
        </View>

        {/* Upload Button */}
        <TouchableOpacity
          style={[styles.uploadBtn, { borderColor: c.primary, opacity: uploading ? 0.6 : 1 }]}
          onPress={handleUpload}
          disabled={uploading}
        >
          <Ionicons name="cloud-upload-outline" size={24} color={c.primary} />
          <Text style={[styles.uploadText, { color: c.primary }]}>
            {uploading ? "Reading file..." : "Upload CSV / Excel File"}
          </Text>
        </TouchableOpacity>

        {/* CSV Format Hint */}
        <View style={[styles.hintCard, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.hintHeader}>
            <Ionicons name="information-circle-outline" size={18} color={c.highlight} />
            <Text style={[styles.hintTitle, { color: c.highlight }]}>CSV Format</Text>
          </View>
          <Text style={[styles.hintText, { color: c.subtext }]}>{SAMPLE_NOTE}</Text>
        </View>

        {/* Schedule */}
        {schedule.length > 0 ? (
          <>
            <View style={styles.scheduleHeader}>
              <Text style={[styles.sectionLabel, { color: c.text }]}>
                📅 Your Schedule ({schedule.length} sessions)
              </Text>
              <TouchableOpacity onPress={clearPlan}>
                <Text style={{ color: "#EF4444", fontWeight: "700", fontSize: 13 }}>Clear</Text>
              </TouchableOpacity>
            </View>

            {dates.map((date, di) => (
              <View key={date} style={{ marginBottom: 16 }}>
                <View style={[styles.dateBadge, { backgroundColor: DAY_COLORS[di % DAY_COLORS.length] }]}>
                  <Text style={styles.dateBadgeText}>{date}</Text>
                </View>
                {grouped[date].map((entry, i) => (
                  <View key={i} style={[styles.entryCard, { backgroundColor: c.card, borderColor: c.border }]}>
                    <View style={[styles.entryDot, { backgroundColor: DAY_COLORS[di % DAY_COLORS.length] }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.entrySubject, { color: c.text }]}>{entry.subject}</Text>
                      <Text style={[styles.entryTopic, { color: c.subtext }]}>{entry.topic}</Text>
                    </View>
                    <View style={[styles.durationTag, { backgroundColor: c.primary + "18" }]}>
                      <Ionicons name="time-outline" size={12} color={c.primary} />
                      <Text style={[styles.durationText, { color: c.primary }]}>{entry.duration}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </>
        ) : (
          <View style={[styles.emptyState, { borderColor: c.border }]}>
            <Ionicons name="calendar-outline" size={48} color={c.subtext} />
            <Text style={[styles.emptyText, { color: c.subtext }]}>
              No study plan yet. Upload a CSV to get started!
            </Text>
          </View>
        )}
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
  },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  heroSub: {
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 16,
    borderStyle: "dashed",
    padding: 18,
    marginBottom: 14,
  },
  uploadText: { fontSize: 15, fontWeight: "700" },
  hintCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  hintHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  hintTitle: { fontSize: 13, fontWeight: "700" },
  hintText: { fontSize: 12, lineHeight: 20, fontFamily: "monospace" },
  scheduleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionLabel: { fontSize: 15, fontWeight: "700" },
  dateBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  dateBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  entryCard: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 6,
  },
  entryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  entrySubject: { fontSize: 14, fontWeight: "700" },
  entryTopic: { fontSize: 12, marginTop: 2 },
  durationTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  durationText: { fontSize: 11, fontWeight: "700" },
  emptyState: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 18,
    padding: 40,
    alignItems: "center",
    gap: 12,
    marginTop: 10,
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
});
