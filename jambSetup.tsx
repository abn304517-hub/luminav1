// app/tests/jambSetup.tsx — JAMB Exam Configuration Screen
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "../components/Header";
import { useTheme } from "../utils/ThemeContext";

type Mode = "Practice" | "Exam" | "Adaptive";

// ── Topics per subject (Biology matches jamb_bio_1983_1987.json subtopics) ───
const JAMB_TOPICS: Record<string, string[]> = {
  English:     ["Grammar", "Comprehension", "Vocabulary", "Writing Skills", "Oral English"],
  Mathematics: ["Algebra", "Geometry", "Trigonometry", "Statistics", "Number Theory", "Calculus"],
  Physics:     ["Mechanics", "Waves & Sound", "Electricity", "Optics", "Thermodynamics", "Atomic Physics"],
  Chemistry:   ["Organic Chemistry", "Inorganic Chemistry", "Physical Chemistry", "Electrochemistry", "Atomic Structure", "Chemical Bonding"],
  Biology: [
    "Plant Biology",
    "Cell Biology & Organisation",
    "Animal Nutrition & Digestion",
    "Ecology & Environment",
    "Genetics & Evolution",
    "Human Physiology",
    "Reproduction",
    "Transport Systems",
    "Coordination & Response",
    "Classification of Living Things",
    "Microbiology & Disease",
    "Nutrition & Feeding",
  ],
  Economics:   ["Demand & Supply", "Market Structures", "National Income", "International Trade", "Agriculture"],
  Government:  ["Political Systems", "Nigerian Government", "International Relations", "Rights & Citizenship"],
  Geography:   ["Physical Geography", "Human Geography", "Map Reading", "Climate"],
  Commerce:    ["Trade", "Business Finance", "Marketing", "Insurance"],
  Accounting:  ["Final Accounts", "Bank Reconciliation", "Ledger Entries", "Ratios"],
  Agriculture: ["Crop Production", "Animal Husbandry", "Soil Science", "Farm Machinery"],
  Literature:  ["Poetry", "Prose", "Drama", "African Literature"],
  History:     ["Pre-Colonial Africa", "Colonial Era", "Post-Independence", "Nigerian History"],
  CRS:         ["Old Testament", "New Testament", "Church History"],
  IRS:         ["Quran Studies", "Hadith", "Islamic Jurisprudence"],
};

const DEFAULT_TOPICS = (subject: string): string[] =>
  JAMB_TOPICS[subject] ?? ["General Topics"];

// ── Section Header ────────────────────────────────────────────────────────────
function SectionHeader({ icon, label, color }: { icon: string; label: string; color: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Ionicons name={icon as any} size={18} color={color} />
      <Text style={[styles.sectionLabel, { color }]}>{label}</Text>
    </View>
  );
}

// ── Mode Pill ─────────────────────────────────────────────────────────────────
function ModePill({ label, active, color, onPress }: {
  label: string; active: boolean; color: string; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.modePill, active && { backgroundColor: color, borderColor: color }]}
      onPress={onPress}
    >
      <Text style={[styles.modePillText, { color: active ? "#fff" : color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── Topic Accordion (dropdown) per subject ────────────────────────────────────
function TopicAccordion({
  subject, topics, selected, onChange, primaryColor, textColor, borderColor, cardBg,
}: {
  subject: string;
  topics: string[];
  selected: string[];
  onChange: (topic: string) => void;
  primaryColor: string;
  textColor: string;
  borderColor: string;
  cardBg: string;
}) {
  const [open, setOpen] = useState(false);
  const allSelected = selected.length === topics.length;

  return (
    <View style={[styles.accordionCard, { borderColor, backgroundColor: cardBg }]}>
      {/* Header row — tap to open/close */}
      <TouchableOpacity style={styles.accordionHeader} onPress={() => setOpen((v) => !v)}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.accordionTitle, { color: textColor }]}>{subject}</Text>
          <Text style={{ fontSize: 11, color: primaryColor, marginTop: 2 }}>
            {selected.length}/{topics.length} topics selected
          </Text>
        </View>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={20}
          color={primaryColor}
        />
      </TouchableOpacity>

      {/* Topic list — shown when open */}
      {open && (
        <View style={[styles.accordionBody, { borderTopColor: borderColor }]}>
          {/* Select All / Deselect All */}
          <TouchableOpacity
            style={[styles.selectAllBtn, { borderColor: primaryColor }]}
            onPress={() => {
              if (allSelected) {
                topics.forEach((t) => { if (selected.includes(t)) onChange(t); });
              } else {
                topics.forEach((t) => { if (!selected.includes(t)) onChange(t); });
              }
            }}
          >
            <Text style={{ color: primaryColor, fontSize: 12, fontWeight: "700" }}>
              {allSelected ? "Deselect All" : "Select All"}
            </Text>
          </TouchableOpacity>

          {topics.map((topic) => {
            const checked = selected.includes(topic);
            return (
              <TouchableOpacity
                key={topic}
                style={[styles.topicRow, { borderBottomColor: borderColor }]}
                onPress={() => onChange(topic)}
              >
                <View style={[
                  styles.checkbox,
                  { borderColor: checked ? primaryColor : borderColor,
                    backgroundColor: checked ? primaryColor : "transparent" },
                ]}>
                  {checked && <Ionicons name="checkmark" size={12} color="#fff" />}
                </View>
                <Text style={[styles.topicText, { color: textColor }]}>{topic}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function JambSetup() {
  const router = useRouter();
  const { subjects: subjectsParam, studentId } = useLocalSearchParams();
  const { theme } = useTheme();
  const c = theme.colors;

  const allSubjects: string[] = subjectsParam ? JSON.parse(subjectsParam as string) : [];

  const [selectedTopics, setSelectedTopics] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    allSubjects.forEach((s) => { initial[s] = [...DEFAULT_TOPICS(s)]; });
    return initial;
  });
  const [questionCount, setQuestionCount] = useState(40);
  const [year, setYear] = useState("Random");
  const [mode, setMode] = useState<Mode>("Practice");
  const [shuffle, setShuffle] = useState(true);
  const [adaptive, setAdaptive] = useState(false);
  const [hours, setHours] = useState(2);
  const [minutes, setMinutes] = useState(0);

  const timerLocked = mode === "Exam" || mode === "Adaptive" || adaptive;

  const handleAdaptiveToggle = (val: boolean) => {
    if (val) {
      if (!allSubjects.includes("English")) {
        Alert.alert("English Required", "Adaptive Mode requires English to be selected.");
        return;
      }
      if (allSubjects.length !== 4) {
        Alert.alert(
          "4 Subjects Required",
          `Adaptive Mode needs exactly 4 subjects (including English). You have ${allSubjects.length}.`,
          [{ text: "Go Back", onPress: () => router.back() }, { text: "Cancel", style: "cancel" }]
        );
        return;
      }
    }
    setAdaptive(val);
    if (val) { setMode("Adaptive"); setHours(2); setMinutes(0); }
    else { setMode("Practice"); }
  };

  const handleModeChange = (val: Mode) => {
    setMode(val);
    if (val === "Adaptive") { handleAdaptiveToggle(true); }
    else { if (val === "Exam") { setHours(2); setMinutes(0); } setAdaptive(false); }
  };

  const toggleTopic = (subject: string, topic: string) => {
    setSelectedTopics((prev) => {
      const cur = prev[subject] || [];
      return {
        ...prev,
        [subject]: cur.includes(topic) ? cur.filter((t) => t !== topic) : [...cur, topic],
      };
    });
  };

  const adjustTime = (unit: "h" | "m", dir: 1 | -1) => {
    if (timerLocked) return;
    if (unit === "h") setHours((h) => Math.max(0, Math.min(5, h + dir)));
    if (unit === "m") setMinutes((m) => Math.max(0, Math.min(55, m + dir * 5)));
  };

  const startExam = () => {
    const anyTopics = allSubjects.some((s) => (selectedTopics[s] || []).length > 0);
    if (!anyTopics) {
      Alert.alert("No Topics", "Please select at least one topic for at least one subject.");
      return;
    }
    if (!studentId || !allSubjects.length) return;

    // Only pass topic filters for a subject if the user actually deselected some topics.
    // If all topics are selected, we pass an empty array so the DB doesn't filter out 
    // questions whose internal subtopic string might not exactly match the UI strings.
    const topicsToPass: Record<string, string[]> = {};
    allSubjects.forEach((s) => {
      if (selectedTopics[s]?.length === DEFAULT_TOPICS(s).length) {
        topicsToPass[s] = []; // Empty means "no filter" (load all)
      } else {
        topicsToPass[s] = selectedTopics[s] || [];
      }
    });

    router.push({
      pathname: "/tests/jambExam",
      params: {
        subjects: JSON.stringify(allSubjects),
        topics: JSON.stringify(topicsToPass),
        questionCount: questionCount.toString(),
        year,
        mode,
        shuffle: shuffle.toString(),
        adaptive: adaptive.toString(),
        examId: Date.now().toString(),
        studentId,
        totalSeconds: (timerLocked ? 7200 : hours * 3600 + minutes * 60).toString(),
      },
    });
  };

  const displayHours   = timerLocked ? 2 : hours;
  const displayMinutes = timerLocked ? 0 : minutes;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="JAMB Setup" onBurgerPress={() => {}} showBack />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Subject Banner */}
        <View style={[styles.banner, { backgroundColor: c.primary }]}>
          <FontAwesome5 name="graduation-cap" size={22} color="#F59E0B" />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Configure JAMB Exam</Text>
            <Text style={styles.bannerSub}>{allSubjects.join(" · ")}</Text>
          </View>
        </View>

        {/* ── Exam Mode ─────────────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="flag-outline" label="Exam Mode" color={c.primary} />
          <View style={styles.modeRow}>
            {(["Practice", "Exam", "Adaptive"] as Mode[]).map((m) => (
              <ModePill
                key={m}
                label={m}
                active={mode === m}
                color={c.primary}
                onPress={() => handleModeChange(m)}
              />
            ))}
          </View>
          <Text style={[styles.modeDesc, { color: c.subtext }]}>
            {mode === "Practice" && "Free practice with adjustable timer and instant feedback."}
            {mode === "Exam" && "Strict JAMB simulation — fixed 2-hour timer, no hints."}
            {mode === "Adaptive" && "AI-powered — requires 4 subjects incl. English, fixed 2-hour timer."}
          </Text>
        </View>

        {/* ── Adaptive AI Toggle ────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.switchRow}>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1, gap: 10 }}>
              <Ionicons name="hardware-chip-outline" size={20} color={c.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchTitle, { color: c.text }]}>Adaptive AI Mode</Text>
                <Text style={[styles.switchSub, { color: c.subtext }]}>Requires 4 subjects including English</Text>
              </View>
            </View>
            <Switch
              value={adaptive}
              onValueChange={handleAdaptiveToggle}
              trackColor={{ false: c.border, true: c.primary + "88" }}
              thumbColor={adaptive ? c.primary : c.subtext}
            />
          </View>
        </View>

        {/* ── Shuffle Toggle ────────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.switchRow}>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1, gap: 10 }}>
              <Ionicons name="shuffle-outline" size={20} color={c.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchTitle, { color: c.text }]}>Shuffle Questions</Text>
                <Text style={[styles.switchSub, { color: c.subtext }]}>Randomise question order every session</Text>
              </View>
            </View>
            <Switch
              value={shuffle}
              onValueChange={setShuffle}
              trackColor={{ false: c.border, true: c.primary + "88" }}
              thumbColor={shuffle ? c.primary : c.subtext}
            />
          </View>
        </View>

        {/* ── Topics per Subject (accordion dropdowns) ──────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="list-outline" label="Topics per Subject" color={c.primary} />
          <Text style={[styles.accordionHint, { color: c.subtext }]}>
            Tap a subject to expand. Deselected topics will NOT appear in your exam.
          </Text>
          {allSubjects.map((sub) => (
            <TopicAccordion
              key={sub}
              subject={sub}
              topics={DEFAULT_TOPICS(sub)}
              selected={selectedTopics[sub] || []}
              onChange={(topic) => toggleTopic(sub, topic)}
              primaryColor={c.primary}
              textColor={c.text}
              borderColor={c.border}
              cardBg={c.background}
            />
          ))}
        </View>

        {/* ── Question Count ────────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="help-circle-outline" label="Question Count" color={c.primary} />
          <View style={[styles.pickerWrap, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Picker
              selectedValue={questionCount}
              onValueChange={(val) => setQuestionCount(val)}
              style={[styles.picker, { color: c.text, backgroundColor: c.surface }]}
              dropdownIconColor={c.primary}
            >
              {[10, 20, 30, 40, 50].map((n) => (
                <Picker.Item key={n} label={`${n} Questions`} value={n} color={theme.dark ? "#fff" : "#000"} />
              ))}
            </Picker>
          </View>
          <Text style={[styles.hint, { color: c.subtext }]}>{questionCount} questions selected</Text>
        </View>

        {/* ── Exam Year ─────────────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="calendar-outline" label="Exam Year" color={c.primary} />
          <View style={[styles.pickerWrap, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Picker
              selectedValue={year}
              onValueChange={(val) => setYear(val)}
              style={[styles.picker, { color: c.text, backgroundColor: c.surface }]}
              dropdownIconColor={c.primary}
            >
              {["Random", "2024", "2023", "2022", "2021", "2020", "2019", "2018",
                "2004", "2003", "2002", "2001", "2000", "1999", "1998", "1997",
                "1996", "1995", "1994", "1993", "1992", "1991", "1990", "1989",
                "1988", "1987", "1986", "1985", "1984", "1983"].map((y) => (
                <Picker.Item
                  key={y}
                  label={y === "Random" ? "🔀 Random Year" : `${y} Exam Papers`}
                  value={y}
                  color={theme.dark ? "#fff" : "#000"}
                />
              ))}
            </Picker>
          </View>
          <Text style={[styles.hint, { color: c.subtext }]}>
            {year === "Random" ? "Questions from all available years" : `${year} past papers`}
          </Text>
        </View>

        {/* ── Timer ─────────────────────────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="timer-outline" label="Timer" color={c.primary} />

          {timerLocked && (
            <View style={styles.lockedBanner}>
              <Ionicons name="lock-closed" size={13} color="#DC2626" />
              <Text style={styles.lockedText}>Timer fixed at 2:00 in {mode} Mode</Text>
            </View>
          )}

          <View style={styles.timerRow}>
            {/* Hours */}
            <View style={styles.timerUnit}>
              <Text style={[styles.timerLabel, { color: c.subtext, marginBottom: 6 }]}>HOURS</Text>
              <View style={styles.timerControlRow}>
                <TouchableOpacity
                  style={[styles.timerBtn, { borderColor: timerLocked ? c.border : c.primary, opacity: timerLocked ? 0.35 : 1 }]}
                  onPress={() => adjustTime("h", -1)}
                  disabled={timerLocked}
                >
                  <Ionicons name="remove" size={16} color={c.primary} />
                </TouchableOpacity>
                <View style={styles.timerValContainer}>
                  <Text style={[styles.timerVal, { color: timerLocked ? c.subtext : c.text }]}>
                    {displayHours.toString().padStart(2, "0")}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.timerBtn, { borderColor: timerLocked ? c.border : c.primary, opacity: timerLocked ? 0.35 : 1 }]}
                  onPress={() => adjustTime("h", 1)}
                  disabled={timerLocked}
                >
                  <Ionicons name="add" size={16} color={c.primary} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.timerColon, { color: c.text, marginTop: 14 }]}>:</Text>

            {/* Minutes */}
            <View style={styles.timerUnit}>
              <Text style={[styles.timerLabel, { color: c.subtext, marginBottom: 6 }]}>MINUTES</Text>
              <View style={styles.timerControlRow}>
                <TouchableOpacity
                  style={[styles.timerBtn, { borderColor: timerLocked ? c.border : c.primary, opacity: timerLocked ? 0.35 : 1 }]}
                  onPress={() => adjustTime("m", -1)}
                  disabled={timerLocked}
                >
                  <Ionicons name="remove" size={16} color={c.primary} />
                </TouchableOpacity>
                <View style={styles.timerValContainer}>
                  <Text style={[styles.timerVal, { color: timerLocked ? c.subtext : c.text }]}>
                    {displayMinutes.toString().padStart(2, "0")}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.timerBtn, { borderColor: timerLocked ? c.border : c.primary, opacity: timerLocked ? 0.35 : 1 }]}
                  onPress={() => adjustTime("m", 1)}
                  disabled={timerLocked}
                >
                  <Ionicons name="add" size={16} color={c.primary} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* ── Start Button ──────────────────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.startBtn, { backgroundColor: c.primary }]}
          onPress={startExam}
        >
          <FontAwesome5 name="play" size={15} color="#fff" />
          <Text style={styles.startBtnText}>Start {mode} Session</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 50 },

  banner: {
    borderRadius: 16, padding: 18,
    flexDirection: "row", alignItems: "center", gap: 12,
    marginBottom: 14, elevation: 3,
    shadowColor: "#000", shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15, shadowRadius: 5,
  },
  bannerTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  bannerSub:   { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 },

  card: {
    borderRadius: 16, padding: 16, borderWidth: 1,
    marginBottom: 14, elevation: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionLabel:  { fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },

  // Mode pills
  modeRow:      { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  modePill: {
    borderWidth: 1.5, borderRadius: 20,
    paddingHorizontal: 18, paddingVertical: 8,
    borderColor: "#ccc",
  },
  modePillText: { fontSize: 13, fontWeight: "700" },
  modeDesc:     { fontSize: 12, marginTop: 10, lineHeight: 18 },

  // Switch
  switchRow:   { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  switchTitle: { fontSize: 14, fontWeight: "700" },
  switchSub:   { fontSize: 12, marginTop: 2 },

  // Accordion topics
  accordionHint: { fontSize: 12, marginBottom: 10, lineHeight: 17 },
  accordionCard: {
    borderWidth: 1, borderRadius: 12,
    marginBottom: 8, overflow: "hidden",
  },
  accordionHeader: {
    flexDirection: "row", alignItems: "center",
    padding: 14,
  },
  accordionTitle: { fontSize: 14, fontWeight: "700" },
  accordionBody: { borderTopWidth: 1, paddingHorizontal: 14, paddingBottom: 8 },
  selectAllBtn: {
    alignSelf: "flex-end", borderWidth: 1, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4, marginTop: 8, marginBottom: 4,
  },
  topicRow: {
    flexDirection: "row", alignItems: "center",
    paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12,
  },
  checkbox: {
    width: 20, height: 20, borderRadius: 5,
    borderWidth: 2, justifyContent: "center", alignItems: "center",
  },
  topicText: { fontSize: 13, fontWeight: "500", flex: 1 },

  // Picker
  pickerWrap: { borderWidth: 1.5, borderRadius: 12, overflow: "hidden", marginBottom: 6 },
  picker:     { height: 52, width: "100%" },
  hint:       { fontSize: 12, fontWeight: "500", marginTop: 2 },

  // Timer
  lockedBanner: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "#FEE2E2", borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, marginBottom: 14,
  },
  lockedText: { color: "#991B1B", fontSize: 12, fontWeight: "600" },
  timerRow:   { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  timerColon: { fontSize: 30, fontWeight: "900" },
  timerUnit:  { alignItems: "center" },
  timerControlRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  timerValContainer: { minWidth: 48, alignItems: "center" },
  timerVal:   { fontSize: 34, fontWeight: "900", lineHeight: 40 },
  timerLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  timerBtn: {
    width: 32, height: 32, borderWidth: 1.5, borderRadius: 16,
    justifyContent: "center", alignItems: "center",
  },

  // Start button
  startBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 10, padding: 18, borderRadius: 16, marginTop: 6,
    elevation: 4,
    shadowColor: "#000", shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2, shadowRadius: 5,
  },
  startBtnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
});
