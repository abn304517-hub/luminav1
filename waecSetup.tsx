// app/tests/waecSetup.tsx — WAEC Exam Configuration Screen
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Header from "../components/Header";
import { useTheme } from "../utils/ThemeContext";

type PaperType = "Objective" | "Essay" | "Both";
type Mode = "Practice" | "Exam" | "ALM";

const WAEC_TOPICS: Record<string, string[]> = {
  Physics: ["Mechanics", "Waves", "Electricity", "Optics", "Thermodynamics", "Atomic Physics"],
  Mathematics: ["Algebra", "Geometry", "Trigonometry", "Statistics", "Number Theory"],
  "English Language": ["Grammar", "Vocabulary", "Comprehension", "Writing"],
  Chemistry: ["Organic Chemistry", "Inorganic Chemistry", "Physical Chemistry", "Electrochemistry"],
  Biology: ["Cell Biology", "Genetics", "Ecology", "Human Physiology", "Evolution"],
  "Agricultural Science": ["Crop Production", "Animal Husbandry", "Soil Science", "Farm Machinery"],
  Economics: ["Demand & Supply", "Market Structures", "National Income", "International Trade"],
  Government: ["Political Systems", "Nigerian Government", "International Relations", "Democracy"],
  Geography: ["Physical Geography", "Human Geography", "Map Reading", "Climate"],
  Commerce: ["Trade", "Business Finance", "Marketing", "Insurance"],
  Accounting: ["Final Accounts", "Bank Reconciliation", "Ledger entries", "Ratios"],
};

const DEFAULT_TOPICS = (subject: string): string[] =>
  WAEC_TOPICS[subject] ?? ["General"];

const SUBJECTS_WITH_PRACTICALS = ["Physics", "Chemistry", "Biology", "Agricultural Science"];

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

      {open && (
        <View style={[styles.accordionBody, { borderTopColor: borderColor }]}>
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

export default function WAECSetup() {
  const { subject, studentId, hasPracticals: hasPracticalsParam } = useLocalSearchParams();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const subjectName = (subject as string) || "Physics";
  const hasPracticals = hasPracticalsParam === "true";

  const allTopics = DEFAULT_TOPICS(subjectName);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([...allTopics]);
  const [paperType, setPaperType] = useState<PaperType>("Both");
  const [mode, setMode] = useState<Mode>("Practice");
  const [objectiveCount, setObjectiveCount] = useState(30);
  const [essayCount, setEssayCount] = useState(5);

  // Timer — only editable in Practice mode
  const [hours, setHours] = useState(2);
  const [minutes, setMinutes] = useState(0);

  const timerLocked = mode === "Exam" || mode === "ALM";

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const adjustTime = (unit: "h" | "m", dir: 1 | -1) => {
    if (timerLocked) return;
    if (unit === "h") setHours((h) => Math.max(0, Math.min(5, h + dir)));
    if (unit === "m") setMinutes((m) => Math.max(0, Math.min(55, m + dir * 5)));
  };

  const handleStart = () => {
    if (selectedTopics.length === 0) return;
    const totalSeconds = timerLocked ? 7200 : hours * 3600 + minutes * 60;
    router.push({
      pathname: "/tests/waecExam" as any,
      params: {
        subject: subjectName,
        studentId,
        topics: JSON.stringify(selectedTopics),
        paperType,
        mode,
        objectiveCount: objectiveCount.toString(),
        essayCount: essayCount.toString(),
        totalSeconds: totalSeconds.toString(),
      },
    });
  };

  // ─── Section Header ────────────────────────────────────────────────────────
  const SectionHeader = ({ icon, label }: { icon: string; label: string }) => (
    <View style={styles.sectionHeader}>
      <Ionicons name={icon as any} size={20} color={c.primary} />
      <Text style={[styles.sectionLabel, { color: c.primary }]}>{label}</Text>
    </View>
  );

  // ─── Pill Selector ─────────────────────────────────────────────────────────
  function PillSelector<T extends string>({
    options,
    value,
    onChange,
    descriptions,
  }: {
    options: T[];
    value: T;
    onChange: (v: T) => void;
    descriptions?: Record<T, string>;
  }) {
    return (
      <View style={styles.pillRow}>
        {options.map((opt) => (
          <TouchableOpacity
            key={opt}
            style={[
              styles.pill,
              { borderColor: c.border },
              value === opt && { backgroundColor: c.primary, borderColor: c.primary },
            ]}
            onPress={() => onChange(opt)}
          >
            <Text style={[styles.pillText, { color: value === opt ? "#fff" : c.text }]}>
              {opt}
            </Text>
            {descriptions?.[opt] && value === opt && (
              <Text style={styles.pillSub}>{descriptions[opt]}</Text>
            )}
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title={`${subjectName} — Setup`} onBurgerPress={() => {}} showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Subject Banner */}
        <View style={[styles.subjectBanner, { backgroundColor: c.primary }]}>
          <FontAwesome5 name="graduation-cap" size={24} color="#F59E0B" />
          <Text style={styles.subjectName}>{subjectName}</Text>
        </View>

        {/* Practical Note */}
        {hasPracticals && (
          <View style={[styles.practicalNote, { backgroundColor: "#EDE9FE", borderColor: "#7C3AED" }]}>
            <Ionicons name="flask" size={16} color="#7C3AED" />
            <Text style={styles.practicalNoteText}>
              Practical questions are integrated into Essay samples for this subject.
            </Text>
          </View>
        )}

        {/* Mode Selection */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="flag-outline" label="Exam Mode" />
          <PillSelector<Mode>
            options={["Practice", "Exam", "ALM"]}
            value={mode}
            onChange={setMode}
          />
          <Text style={[styles.modeDesc, { color: c.subtext }]}>
            {mode === "Practice" && "Free practice with adjustable timer and instant feedback."}
            {mode === "Exam" && "Strict simulation — fixed 2-hour timer, no hints."}
            {mode === "ALM" && "Adaptive Learning — fixed timer with real-time AI explanations."}
          </Text>
        </View>

        {/* Paper Type */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="document-text-outline" label="Paper Type" />
          <PillSelector<PaperType>
            options={["Objective", "Essay", "Both"]}
            value={paperType}
            onChange={setPaperType}
          />
        </View>

        {/* Question Volume */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="help-circle-outline" label="Question Volume" />

          {(paperType === "Objective" || paperType === "Both") && (
            <View style={{ marginBottom: 16 }}>
              <Text style={[styles.sliderLabel, { color: c.text, marginBottom: 8 }]}>Objective Questions</Text>
              <View style={[styles.pickerWrap, { borderColor: c.border, backgroundColor: c.surface }]}>
                <Picker
                  selectedValue={objectiveCount}
                  onValueChange={(v) => setObjectiveCount(v)}
                  style={[styles.picker, { color: c.text, backgroundColor: c.surface }]}
                  dropdownIconColor={c.primary}
                >
                  {[10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((n) => (
                    <Picker.Item key={n} label={`${n} Questions`} value={n} color={theme.dark ? "#fff" : "#000"} />
                  ))}
                </Picker>
              </View>
            </View>
          )}

          {(paperType === "Essay" || paperType === "Both") && (
            <View>
              <Text style={[styles.sliderLabel, { color: c.text, marginBottom: 8 }]}>Essay Questions</Text>
              <View style={[styles.pickerWrap, { borderColor: c.border, backgroundColor: c.surface }]}>
                <Picker
                  selectedValue={essayCount}
                  onValueChange={(v) => setEssayCount(v)}
                  style={[styles.picker, { color: c.text, backgroundColor: c.surface }]}
                  dropdownIconColor={c.primary}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <Picker.Item key={n} label={`${n} Questions`} value={n} color={theme.dark ? "#fff" : "#000"} />
                  ))}
                </Picker>
              </View>
            </View>
          )}
        </View>

        {/* Timer */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="timer-outline" label="Timer" />
          {timerLocked && (
            <View style={[styles.lockedBanner, { backgroundColor: "#FEE2E2" }]}>
              <Ionicons name="lock-closed" size={14} color="#DC2626" />
              <Text style={{ color: "#991B1B", fontSize: 12, fontWeight: "600", marginLeft: 6 }}>
                Timer is fixed at 2 hours in {mode} Mode
              </Text>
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
                    {(timerLocked ? 2 : hours).toString().padStart(2, "0")}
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
                    {(timerLocked ? 0 : minutes).toString().padStart(2, "0")}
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

        {/* Topic Checklist */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <SectionHeader icon="list-outline" label="Topics" />
          <TopicAccordion
            subject="Select Topics"
            topics={allTopics}
            selected={selectedTopics}
            onChange={toggleTopic}
            primaryColor={c.primary}
            textColor={c.text}
            borderColor={c.border}
            cardBg={c.background}
          />

          {selectedTopics.length === 0 && (
            <Text style={{ color: "#EF4444", fontSize: 12, marginTop: 6 }}>
              Select at least one topic to continue.
            </Text>
          )}
        </View>

        {/* Start Button */}
        <TouchableOpacity
          style={[styles.startBtn, { backgroundColor: c.primary, opacity: selectedTopics.length === 0 ? 0.5 : 1 }]}
          onPress={handleStart}
          disabled={selectedTopics.length === 0}
        >
          <FontAwesome5 name="play" size={16} color="#fff" />
          <Text style={styles.startBtnText}>Start {mode} Session</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 50 },
  subjectBanner: {
    borderRadius: 16,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
    elevation: 3,
  },
  subjectName: { color: "#fff", fontSize: 20, fontWeight: "800" },
  practicalNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  practicalNoteText: { color: "#5B21B6", fontSize: 13, fontWeight: "600", flex: 1 },
  card: {
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  sectionLabel: { fontSize: 14, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  pillRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: {
    borderWidth: 1.5,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
  },
  pillText: { fontSize: 13, fontWeight: "700" },
  pillSub: { fontSize: 10, color: "rgba(255,255,255,0.8)", marginTop: 2 },
  modeDesc: { fontSize: 12, marginTop: 10, lineHeight: 18 },
  sliderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sliderLabel: { fontSize: 14, fontWeight: "600" },
  sliderValue: { fontSize: 22, fontWeight: "900" },
  sliderRange: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  rangeText: { fontSize: 11 },
  pickerWrap: { borderWidth: 1.5, borderRadius: 12, overflow: "hidden", marginBottom: 6 },
  picker:     { height: 52, width: "100%" },
  lockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  timerRow:   { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 4 },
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
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  topicText: { fontSize: 13, fontWeight: "500", flex: 1 },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 18,
    borderRadius: 16,
    marginTop: 6,
    elevation: 4,
  },
  startBtnText: { color: "#fff", fontSize: 17, fontWeight: "800" },
});
