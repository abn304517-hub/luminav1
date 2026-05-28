// app/tests/waecExam.tsx â€” WAEC Multi-mode Exam Engine + Full Results Screen
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { firestore } from "../utils/firebase";
import { useTheme } from "../utils/ThemeContext";

// â”€â”€â”€ Data imports â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
import physicsData from "./data/waec_physics.json";
import mathData from "./data/waec_mathematics.json";
import englishData from "./data/waec_english.json";

interface ObjectiveQuestion {
  id: number;
  topic: string;
  question: string;
  options: Record<string, string>;
  correctAnswer: string;
  year: number;
  difficulty: string;
  explanation?: string;
  trapType?: string;
}

interface EssayQuestion {
  id: number;
  topic: string;
  question: string;
  modelAnswer: string;
  year: number;
  type: "essay" | "practical";
}

type AnyQuestion = (ObjectiveQuestion | EssayQuestion) & { _type: "objective" | "essay" };

const DATA_MAP: Record<string, any> = {
  Physics: physicsData,
  Mathematics: mathData,
  "English Language": englishData,
};

function isObjective(q: AnyQuestion): q is ObjectiveQuestion & { _type: "objective" } {
  return q._type === "objective";
}

// â”€â”€â”€ Trap Detection Algorithm (near-miss) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface TrapEntry {
  question: string;
  topic: string;
  selected: string;
  correct: string;
  selectedText: string;
  correctText: string;
  trapLabel: string;
}

function detectTraps(
  questions: AnyQuestion[],
  answers: Record<number, string>
): TrapEntry[] {
  const traps: TrapEntry[] = [];
  const optionOrder = ["A", "B", "C", "D", "E"];

  questions.forEach((q) => {
    if (!isObjective(q)) return;
    const selected = answers[q.id];
    if (!selected || selected === q.correctAnswer) return;

    const correctIdx = optionOrder.indexOf(q.correctAnswer);
    const selectedIdx = optionOrder.indexOf(selected);

    // Near-miss = within 1 position of correct answer (e.g. picked B instead of A or C)
    const isNearMiss = Math.abs(correctIdx - selectedIdx) === 1;

    if (isNearMiss) {
      traps.push({
        question: q.question.slice(0, 80) + (q.question.length > 80 ? "â€¦" : ""),
        topic: q.topic,
        selected,
        correct: q.correctAnswer,
        selectedText: q.options[selected] || selected,
        correctText: q.options[q.correctAnswer] || q.correctAnswer,
        trapLabel: q.trapType || "Near-miss selection",
      });
    }
  });
  return traps;
}

// â”€â”€â”€ Score Ring Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function ScoreRing({ pct, size = 120, color }: { pct: number; size?: number; color: string }) {
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDash = circumference * (pct / 100);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {/* Background circle simulation */}
      <View style={{
        position: "absolute",
        width: size, height: size, borderRadius: size / 2,
        borderWidth: 8, borderColor: "#E2E8F0",
      }} />
      {/* Foreground arc overlay â€“ we fake it with a border trick */}
      <View style={{
        position: "absolute",
        width: size, height: size, borderRadius: size / 2,
        borderWidth: 8,
        borderColor: color,
        borderTopColor: pct < 25 ? "#E2E8F0" : color,
        borderRightColor: pct < 50 ? "#E2E8F0" : color,
        borderBottomColor: pct < 75 ? "#E2E8F0" : color,
        borderLeftColor: pct < 100 ? "#E2E8F0" : color,
        transform: [{ rotate: "-90deg" }],
        opacity: 0.0, // hide â€” use text only, full ring is decorative
      }} />
      <Text style={{ fontSize: 26, fontWeight: "900", color }}>{pct}%</Text>
      <Text style={{ fontSize: 10, color: "#64748B", fontWeight: "600" }}>SCORE</Text>
    </View>
  );
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function WAECExam() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const subject = (params.subject as string) || "Physics";
  const studentId = params.studentId as string;
  const mode = (params.mode as string) || "Practice";
  const paperType = (params.paperType as string) || "Both";
  const topics: string[] = params.topics ? JSON.parse(params.topics as string) : [];
  const objectiveCount = parseInt(params.objectiveCount as string) || 20;
  const essayCount = parseInt(params.essayCount as string) || 3;
  const totalSeconds = parseInt(params.totalSeconds as string) || 7200;

  const isALM = mode === "ALM";
  const isExam = mode === "Exam";
  const isPractice = mode === "Practice";

  // â”€â”€â”€ Load Questions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const loadQuestions = (): AnyQuestion[] => {
    const data = DATA_MAP[subject];
    if (!data) return [];
    const result: AnyQuestion[] = [];

    if (paperType !== "Essay" && data.objective) {
      const pool = data.objective.filter(
        (q: ObjectiveQuestion) => !topics.length || topics.includes(q.topic)
      );
      [...pool].sort(() => Math.random() - 0.5).slice(0, objectiveCount).forEach(
        (q: ObjectiveQuestion) => result.push({ ...q, _type: "objective" })
      );
    }
    if (paperType !== "Objective" && data.essay) {
      let essayPool = [...data.essay];
      if (data.practical) essayPool = [...essayPool, ...data.practical];
      essayPool.filter(
        (q: EssayQuestion) => !topics.length || topics.includes(q.topic)
      ).slice(0, essayCount).forEach(
        (q: EssayQuestion) => result.push({ ...q, _type: "essay" })
      );
    }
    return result;
  };

  const [questions] = useState<AnyQuestion[]>(loadQuestions);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(totalSeconds);
  const [timeTaken, setTimeTaken] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});
  const [reviewMode, setReviewMode] = useState(false);
  // Track which paper section to view (only relevant if paperType === "Both")
  const [paperSection, setPaperSection] = useState<"objective" | "essay">(
    paperType === "Essay" ? "essay" : "objective"
  );
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Derived lists per section
  const objectiveQs = questions.filter((q) => q._type === "objective");
  const essayQs = questions.filter((q) => q._type === "essay");
  const visibleQuestions = paperSection === "objective" ? objectiveQs : essayQs;

  // â”€â”€â”€ Timer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (submitted) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { clearInterval(timerRef.current!); finalize(); return 0; }
        return prev - 1;
      });
      setTimeTaken((p) => p + 1);
    }, 1000);
    return () => clearInterval(timerRef.current!);
  }, [submitted]);

  const formatTime = (s: number) => {
    const h = Math.floor(s / 3600).toString().padStart(2, "0");
    const m = Math.floor((s % 3600) / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${h}:${m}:${sec}`;
  };

  const timerColor = timeLeft < 300 ? "#EF4444" : c.primary;

  // â”€â”€â”€ Answer + ALM reveal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleObjectiveAnswer = (q: AnyQuestion, choice: string) => {
    if (answers[q.id] && !isPractice && !isALM) return;
    setAnswers((prev) => ({ ...prev, [q.id]: choice }));
  };

  // â”€â”€â”€ Submit â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleSubmit = async (autoSubmit = false) => {
    if (!autoSubmit) {
      Alert.alert("Submit Exam?", "Are you sure you want to submit?", [
        { text: "Cancel", style: "cancel" },
        { text: "Submit", style: "destructive", onPress: () => finalize() },
      ]);
    } else {
      finalize();
    }
  };

  // â”€â”€â”€ Result state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [resultScore, setResultScore] = useState(0);
  const [resultCorrect, setResultCorrect] = useState(0);
  const [resultTotal, setResultTotal] = useState(0);
  const [trapReport, setTrapReport] = useState<TrapEntry[]>([]);

  const finalize = async () => {
    clearInterval(timerRef.current!);
    const objectiveQs = questions.filter((q) => q._type === "objective") as (ObjectiveQuestion & { _type: "objective" })[];
    const correct = objectiveQs.filter((q) => answers[q.id] === q.correctAnswer).length;
    const total = objectiveQs.length;
    const score = total > 0 ? Math.round((correct / total) * 100) : 0;
    const traps = detectTraps(questions, answers);

    setResultScore(score);
    setResultCorrect(correct);
    setResultTotal(total);
    setTrapReport(traps);

    // â”€â”€ Save to Firestore â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    try {
      const resultData = {
        studentId,
        examType: "WAEC",
        subject,
        mode,
        score,
        correct,
        total,
        timeTaken: totalSeconds - timeLeft,
        trapsTriggered: traps.length,
        trapDetails: traps.map((t) => ({ topic: t.topic, selected: t.selected, correct: t.correct })),
        essayAttempted: questions.filter((q) => q._type === "essay" && answers[q.id]).length,
        answers: Object.entries(answers).reduce((acc, [k, v]) => ({ ...acc, [k]: v }), {}),
        questions: objectiveQs.map((q) => ({
          id: q.id, topic: q.topic, correctAnswer: q.correctAnswer, difficulty: q.difficulty,
        })),
        timestamp: serverTimestamp(),
      };
      await addDoc(collection(firestore, "results"), resultData);

      // Also cache locally for offline analytics
      const stored = await AsyncStorage.getItem(`pastResults_${studentId}`) || "[]";
      const history = JSON.parse(stored);
      history.push({
        examId: `waec_${Date.now()}`,
        type: "WAEC",
        subject,
        mode,
        score,
        date: new Date().toISOString(),
        questions: objectiveQs,
        answers,
        trapsCount: traps.length,
      });
      await AsyncStorage.setItem(`pastResults_${studentId}`, JSON.stringify(history));
    } catch (e) {
      console.warn("Could not save to Firestore:", e);
    }

    setSubmitted(true);
  };

  // â”€â”€â”€ RESULTS SCREEN â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (submitted && !reviewMode) {
    const passed = resultScore >= 50;
    const scoreColor = resultScore >= 70 ? "#059669" : resultScore >= 50 ? "#F59E0B" : "#EF4444";
    const incorrect = resultTotal - resultCorrect;
    const unanswered = questions.filter(
      (q) => q._type === "objective" && !answers[(q as ObjectiveQuestion).id]
    ).length;

    // Per-topic breakdown
    const objectiveQs = questions.filter((q) => q._type === "objective") as (ObjectiveQuestion & { _type: "objective" })[];
    const topicMap: Record<string, { correct: number; total: number }> = {};
    objectiveQs.forEach((q) => {
      if (!topicMap[q.topic]) topicMap[q.topic] = { correct: 0, total: 0 };
      topicMap[q.topic].total++;
      if (answers[q.id] === q.correctAnswer) topicMap[q.topic].correct++;
    });

    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        {/* Results Header */}
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <View style={styles.taskCenter}>
            <Text style={[styles.taskSubject, { color: c.text }]}>Results â€” {subject}</Text>
            <View style={[styles.modeBadge, { backgroundColor: passed ? "#059669" : "#EF4444" }]}>
              <Text style={styles.modeBadgeText}>{passed ? "PASSED âœ“" : "FAILED âœ—"}</Text>
            </View>
          </View>
        </View>

        <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

          {/* â”€â”€ 1. Score Panel â”€â”€ */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: scoreColor + "40" }]}>
            <Text style={[styles.panelTitle, { color: c.text }]}>Your Score</Text>
            <View style={styles.scoreRow}>
              {/* Big ring */}
              <View style={styles.ringWrap}>
                <View style={[styles.ringOuter, { borderColor: scoreColor + "30" }]}>
                  <View style={[styles.ringInner, { borderColor: scoreColor }]}>
                    <Text style={[styles.ringPct, { color: scoreColor }]}>{resultScore}%</Text>
                    <Text style={[styles.ringLabel, { color: c.subtext }]}>SCORE</Text>
                  </View>
                </View>
              </View>
              {/* Stats grid */}
              <View style={styles.scoreStats}>
                {[
                  { label: "Correct", value: resultCorrect, color: "#059669", icon: "checkmark-circle" },
                  { label: "Wrong", value: incorrect, color: "#EF4444", icon: "close-circle" },
                  { label: "Unanswered", value: unanswered, color: "#F59E0B", icon: "help-circle" },
                  { label: "Total Qs", value: resultTotal, color: c.primary, icon: "list" },
                ].map((s) => (
                  <View key={s.label} style={styles.scoreStat}>
                    <Ionicons name={s.icon as any} size={16} color={s.color} />
                    <Text style={[styles.scoreStatNum, { color: s.color }]}>{s.value}</Text>
                    <Text style={[styles.scoreStatLabel, { color: c.subtext }]}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View style={[styles.passBanner, { backgroundColor: passed ? "#D1FAE5" : "#FEE2E2" }]}>
              <FontAwesome5
                name={passed ? "trophy" : "times-circle"}
                size={14}
                color={passed ? "#059669" : "#EF4444"}
              />
              <Text style={[styles.passBannerText, { color: passed ? "#065F46" : "#991B1B" }]}>
                {passed
                  ? `Great job! You scored ${resultScore}% â€” above the 50% threshold.`
                  : `You scored ${resultScore}%. Aim for 50%+ to pass. Don't give up!`}
              </Text>
            </View>
          </View>

          {/* â”€â”€ 2. Topic Breakdown â”€â”€ */}
          {Object.keys(topicMap).length > 0 && (
            <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.panelTitle, { color: c.text }]}>ðŸ“Š Topic Breakdown</Text>
              {Object.entries(topicMap).map(([topic, stat]) => {
                const pct = Math.round((stat.correct / stat.total) * 100);
                const barColor = pct >= 70 ? "#059669" : pct >= 50 ? "#F59E0B" : "#EF4444";
                return (
                  <View key={topic} style={styles.topicBreakRow}>
                    <View style={styles.topicBreakHeader}>
                      <Text style={[styles.topicBreakName, { color: c.text }]} numberOfLines={1}>
                        {topic}
                      </Text>
                      <Text style={[styles.topicBreakPct, { color: barColor }]}>
                        {pct}% ({stat.correct}/{stat.total})
                      </Text>
                    </View>
                    <View style={[styles.barBg, { backgroundColor: c.border }]}>
                      <View style={[styles.barFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* â”€â”€ 3. Trap Report â”€â”€ */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.panelHeaderRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="warning-outline" size={18} color={c.primary} />
                <Text style={[styles.panelTitle, { color: c.text, marginBottom: 0 }]}>Trap Report</Text>
              </View>
              <View style={[styles.trapBadge, { backgroundColor: trapReport.length > 0 ? "#FEE2E2" : "#D1FAE5" }]}>
                <Text style={{ fontSize: 11, fontWeight: "800", color: trapReport.length > 0 ? "#991B1B" : "#065F46" }}>
                  {trapReport.length} trap{trapReport.length !== 1 ? "s" : ""} triggered
                </Text>
              </View>
            </View>
            {trapReport.length === 0 ? (
              <View style={styles.emptyTrap}>
                <Ionicons name="shield-checkmark" size={32} color="#059669" />
                <Text style={[styles.emptyTrapText, { color: c.subtext }]}>
                  No traps detected! You made confident, decisive choices.
                </Text>
              </View>
            ) : (
              trapReport.map((trap, i) => (
                <View key={i} style={[styles.trapCard, { borderColor: "#FCA5A5", backgroundColor: "#FFF5F5" }]}>
                  <View style={styles.trapHeader}>
                    <Ionicons name="warning" size={14} color="#EF4444" />
                    <Text style={[styles.trapTopic, { color: "#991B1B" }]}>{trap.topic}</Text>
                  </View>
                  <Text style={[styles.trapQuestion, { color: "#1E293B" }]} numberOfLines={2}>
                    &ldquo;{trap.question}&rdquo;
                  </Text>
                  <View style={styles.trapAnswerRow}>
                    <View style={styles.trapAnswerChip}>
                      <Text style={styles.trapAnswerLabel}>You chose:</Text>
                      <Text style={[styles.trapAnswerVal, { color: "#EF4444" }]}>
                        {trap.selected}. {trap.selectedText}
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={14} color="#64748B" />
                    <View style={styles.trapAnswerChip}>
                      <Text style={styles.trapAnswerLabel}>Correct:</Text>
                      <Text style={[styles.trapAnswerVal, { color: "#059669" }]}>
                        {trap.correct}. {trap.correctText}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.trapLabelText, { color: "#92400E" }]}>
                    âš¡ {trap.trapLabel} â€” so close! Review this type carefully.
                  </Text>
                </View>
              ))
            )}
          </View>

          {/* â”€â”€ 4. Time Stats â”€â”€ */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.panelTitle, { color: c.text }]}>â± Time Analysis</Text>
            <View style={styles.timeRow}>
              {[
                { label: "Time Taken", value: formatTime(timeTaken) },
                { label: "Time Left", value: formatTime(timeLeft) },
                { label: "Avg/Question", value: resultTotal > 0 ? `${Math.round(timeTaken / resultTotal)}s` : "â€”" },
              ].map((t) => (
                <View key={t.label} style={[styles.timeBox, { backgroundColor: c.surface, borderColor: c.border }]}>
                  <Text style={[styles.timeVal, { color: c.text }]}>{t.value}</Text>
                  <Text style={[styles.timeLabel, { color: c.subtext }]}>{t.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* â”€â”€ 5. Actions â”€â”€ */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: c.surface, borderColor: c.border }]}
              onPress={() => router.replace(`/dashboard?studentId=${studentId}` as any)}
            >
              <Ionicons name="home-outline" size={18} color={c.primary} />
              <Text style={[styles.actionBtnText, { color: c.primary }]}>Home</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: "#F59E0B22", borderColor: "#F59E0B" }]}
              onPress={() => setReviewMode(true)}
            >
              <Ionicons name="book-outline" size={18} color="#D97706" />
              <Text style={[styles.actionBtnText, { color: "#D97706" }]}>Review</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: c.primary, borderColor: c.primary }]}
              onPress={() => router.back()}
            >
              <Ionicons name="refresh-outline" size={18} color="#fff" />
              <Text style={[styles.actionBtnText, { color: "#fff" }]}>Retake</Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </SafeAreaView>
    );
  }

  // â”€â”€â”€ REVIEW MODE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (submitted && reviewMode) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <TouchableOpacity onPress={() => setReviewMode(false)} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={c.primary} />
          </TouchableOpacity>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]} numberOfLines={1}>
            Review — {subject}
          </Text>
          <View style={[styles.modeBadge, { backgroundColor: "#7C3AED" }]}>
            <Text style={styles.modeBadgeText}>REVIEW</Text>
          </View>
        </View>

        {/* ─── Paper Section Switcher ─── */}
        {paperType === "Both" && (
          <View style={[styles.sectionSwitcher, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
            <TouchableOpacity
              style={[
                styles.sectionTab,
                paperSection === "objective" && { borderBottomColor: c.primary, borderBottomWidth: 2.5 },
              ]}
              onPress={() => setPaperSection("objective")}
            >
              <Ionicons name="list" size={14} color={paperSection === "objective" ? c.primary : c.subtext} />
              <Text style={[styles.sectionTabText, { color: paperSection === "objective" ? c.primary : c.subtext }]}>
                Objective
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.sectionTab,
                paperSection === "essay" && { borderBottomColor: c.primary, borderBottomWidth: 2.5 },
              ]}
              onPress={() => setPaperSection("essay")}
            >
              <Ionicons name="create" size={14} color={paperSection === "essay" ? c.primary : c.subtext} />
              <Text style={[styles.sectionTabText, { color: paperSection === "essay" ? c.primary : c.subtext }]}>
                Essay
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {visibleQuestions.map((q, idx) => {
            if (!isObjective(q)) {
              // RENDER ESSAY REVIEW
              return (
                <View key={q.id} style={[styles.questionCard, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={styles.typeBadgeRow}>
                    <Text style={[styles.topicTag, { color: c.subtext }]}>{q.topic}</Text>
                    {answers[q.id] ? <Ionicons name="checkmark-circle" size={18} color="#059669" /> : <Ionicons name="help-circle" size={18} color="#F59E0B" />}
                  </View>
                  <Text style={[styles.questionText, { color: c.text }]}>{idx + 1}. {q.question}</Text>
                  
                  <View style={{ marginTop: 12 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: c.subtext, marginBottom: 4 }}>Your Answer:</Text>
                    <Text style={{ fontSize: 14, color: answers[q.id] ? c.text : c.subtext, fontStyle: answers[q.id] ? "normal" : "italic" }}>
                      {answers[q.id] || "No answer provided"}
                    </Text>
                  </View>

                  <View style={[styles.explanationBox, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", marginTop: 16, flexDirection: "column", alignItems: "flex-start" }]}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#065F46", marginBottom: 4 }}>Model Answer:</Text>
                    <Text style={[styles.explanationText, { color: "#065F46" }]}>{(q as any).modelAnswer}</Text>
                  </View>
                </View>
              );
            }

            // RENDER OBJECTIVE REVIEW
            const selected = answers[q.id];
            const isRight = selected === q.correctAnswer;
            const isWrong = selected && !isRight;

            return (
              <View key={q.id} style={[styles.questionCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <View style={styles.typeBadgeRow}>
                  <Text style={[styles.topicTag, { color: c.subtext }]}>{q.topic}</Text>
                  {isRight && <Ionicons name="checkmark-circle" size={18} color="#059669" />}
                  {isWrong && <Ionicons name="close-circle" size={18} color="#EF4444" />}
                  {!selected && <Ionicons name="help-circle" size={18} color="#F59E0B" />}
                </View>
                <Text style={[styles.questionText, { color: c.text }]}>
                  {idx + 1}. {q.question}
                </Text>
                <View style={styles.optionsContainer}>
                  {Object.entries(q.options).map(([key, value]) => {
                    const isCorrectOpt = key === q.correctAnswer;
                    const isSelectedOpt = key === selected;
                    return (
                      <View
                        key={key}
                        style={[
                          styles.option,
                          { borderColor: c.border, backgroundColor: c.surface },
                          isCorrectOpt && { borderColor: "#059669", backgroundColor: "#D1FAE5" },
                          isSelectedOpt && !isCorrectOpt && { borderColor: "#EF4444", backgroundColor: "#FEE2E2" },
                        ]}
                      >
                        <View style={[
                          styles.optionKey,
                          { backgroundColor: isCorrectOpt ? "#059669" : isSelectedOpt ? "#EF4444" : c.border + "50" }
                        ]}>
                          <Text style={[styles.optionKeyText, { color: (isCorrectOpt || isSelectedOpt) ? "#fff" : c.text }]}>
                            {key}
                          </Text>
                        </View>
                        <Text style={[styles.optionText, { color: c.text }]}>{value}</Text>
                        {isCorrectOpt && <Ionicons name="checkmark-circle" size={16} color="#059669" />}
                        {isSelectedOpt && !isCorrectOpt && <Ionicons name="close-circle" size={16} color="#EF4444" />}
                      </View>
                    );
                  })}
                </View>
                {q.explanation && (
                  <View style={[styles.explanationBox, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
                    <Ionicons name="information-circle" size={16} color="#1D4ED8" />
                    <Text style={[styles.explanationText, { color: "#1E40AF" }]}>{q.explanation}</Text>
                  </View>
                )}
              </View>
            );
          })}

          <TouchableOpacity
            style={[styles.btn, { backgroundColor: c.primary, alignSelf: "center", paddingHorizontal: 32, marginTop: 20 }]}
            onPress={() => setReviewMode(false)}
          >
            <Text style={styles.btnText}>Back to Results</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // â”€â”€â”€ EXAM SCREEN â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (questions.length === 0) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={c.primary} />
          </TouchableOpacity>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]}>WAEC Exam</Text>
        </View>
        <View style={[styles.center, { backgroundColor: c.background }]}>
          <Ionicons name="alert-circle-outline" size={48} color={c.subtext} />
          <Text style={[styles.emptyText, { color: c.subtext }]}>
            No questions available for the selected configuration.{"\n"}
            Try choosing different topics or a broader paper type.
          </Text>
          <TouchableOpacity style={[styles.btn, { backgroundColor: c.primary }]} onPress={() => router.back()}>
            <Text style={styles.btnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const q = visibleQuestions[current];

  // Count answered per section for the mini-grid
  const answeredObjective = objectiveQs.filter((q) => answers[q.id]).length;
  const answeredEssay = essayQs.filter((q) => answers[q.id]).length;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
      {/* â”€â”€â”€ Task Bar â”€â”€â”€ */}
      <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={c.primary} />
        </TouchableOpacity>
        <View style={styles.taskCenter}>
          <Text style={[styles.taskSubject, { color: c.text }]}>{subject}</Text>
          <View style={[styles.modeBadge, { backgroundColor: isALM ? "#7C3AED" : isExam ? "#DC2626" : "#059669" }]}>
            <Text style={styles.modeBadgeText}>{mode}</Text>
          </View>
        </View>
        <View style={[styles.timerBox, { borderColor: timerColor }]}>
          <Ionicons name="time-outline" size={14} color={timerColor} />
          <Text style={[styles.timerText, { color: timerColor }]}>{formatTime(timeLeft)}</Text>
        </View>
      </View>

      {/* â”€â”€â”€ Paper Section Switcher (Objective / Essay) â”€â”€â”€ */}
      {paperType === "Both" && (
        <View style={[styles.sectionSwitcher, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <TouchableOpacity
            style={[
              styles.sectionTab,
              paperSection === "objective" && { borderBottomColor: c.primary, borderBottomWidth: 2.5 },
            ]}
            onPress={() => { setPaperSection("objective"); setCurrent(0); }}
          >
            <Ionicons name="list" size={14} color={paperSection === "objective" ? c.primary : c.subtext} />
            <Text style={[styles.sectionTabText, { color: paperSection === "objective" ? c.primary : c.subtext }]}>
              Objective ({answeredObjective}/{objectiveQs.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.sectionTab,
              paperSection === "essay" && { borderBottomColor: c.primary, borderBottomWidth: 2.5 },
            ]}
            onPress={() => { setPaperSection("essay"); setCurrent(0); }}
          >
            <Ionicons name="create" size={14} color={paperSection === "essay" ? c.primary : c.subtext} />
            <Text style={[styles.sectionTabText, { color: paperSection === "essay" ? c.primary : c.subtext }]}>
              Essay ({answeredEssay}/{essayQs.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Progress bar */}
        <View style={[styles.progressBar, { backgroundColor: c.border }]}>
          <View style={[styles.progressFill, {
            width: `${((current + 1) / Math.max(visibleQuestions.length, 1)) * 100}%` as any,
            backgroundColor: c.primary,
          }]} />
        </View>
        <Text style={[styles.progressText, { color: c.subtext }]}>
          {paperSection === "objective" ? "Objective" : "Essay"} Question {current + 1} of {visibleQuestions.length}
        </Text>

        {/* Question Card */}
        <View style={[styles.questionCard, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.typeBadgeRow}>
            <View style={[styles.typeBadge, { backgroundColor: q._type === "objective" ? "#DBEAFE" : "#FEF3C7" }]}>
              <Text style={[styles.typeBadgeText, { color: q._type === "objective" ? "#1D4ED8" : "#92400E" }]}>
                {q._type === "essay" && (q as any).type === "practical" ? "ðŸ“ Practical" : q._type === "objective" ? "ðŸ“ Objective" : "âœï¸ Essay"}
              </Text>
            </View>
            <Text style={[styles.topicTag, { color: c.subtext }]}>{q.topic}</Text>
          </View>

          <Text style={[styles.questionText, { color: c.text }]}>
            {current + 1}. {q.question}
          </Text>

          {/* Objective Options */}
          {isObjective(q) && (
            <View style={styles.optionsContainer}>
              {Object.entries(q.options).map(([key, value]) => {
                const selected = answers[q.id] === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.option,
                      { borderColor: c.border, backgroundColor: c.surface },
                      selected && { borderColor: c.primary, backgroundColor: c.primary + "15" },
                    ]}
                    onPress={() => handleObjectiveAnswer(q, key)}
                  >
                    <View style={[styles.optionKey, { backgroundColor: selected ? c.primary : c.border + "50" }]}>
                      <Text style={[styles.optionKeyText, { color: selected ? "#fff" : c.text }]}>{key}</Text>
                    </View>
                    <Text style={[styles.optionText, { color: c.text, flex: 1 }]}>{value}</Text>
                  </TouchableOpacity>
                );
              })}
              
              {/* Explanation in ALM/Practice mode */}
              {(isALM || isPractice) && answers[q.id] && q.explanation && (
                <View style={{ marginTop: 8 }}>
                  <TouchableOpacity 
                    onPress={() => setShowExplanation(p => ({ ...p, [q.id]: !p[q.id] }))} 
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 }}
                  >
                    <Ionicons name={showExplanation[q.id] ? "chevron-up" : "chevron-down"} size={16} color={c.primary} />
                    <Text style={{ color: c.primary, fontWeight: "600" }}>
                      {showExplanation[q.id] ? "Hide Explanation" : "View Explanation"}
                    </Text>
                  </TouchableOpacity>
                  {showExplanation[q.id] && (
                    <View style={[styles.explanationBox, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", flexDirection: "column", alignItems: "flex-start" }]}>
                      <Text style={[styles.explanationText, { color: "#1E40AF", fontWeight: "700", marginBottom: 4 }]}>
                        Correct Answer: {q.correctAnswer}
                      </Text>
                      <Text style={[styles.explanationText, { color: "#1E40AF" }]}>
                        {q.explanation}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          )}

          {/* Essay */}
          {!isObjective(q) && (
            <View>
              <Text style={[styles.essayPromptLabel, { color: c.subtext }]}>Write your answer below:</Text>
              <TextInput
                style={[styles.essayInput, { borderColor: c.border, color: c.text, backgroundColor: c.background }]}
                multiline numberOfLines={8}
                placeholder="Write your answer here..."
                placeholderTextColor={c.subtext}
                value={answers[q.id] || ""}
                onChangeText={(v) => setAnswers((prev) => ({ ...prev, [q.id]: v }))}
              />
              {(isALM || isPractice) && (
                <TouchableOpacity style={[styles.modelAnswerBtn, { borderColor: c.primary }]} onPress={() => setShowModelAnswer(true)}>
                  <Ionicons name="bulb-outline" size={16} color={c.primary} />
                  <Text style={[styles.modelAnswerBtnText, { color: c.primary }]}>
                    {isALM ? "View AI Hint" : "View Model Answer"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Navigation */}
        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navBtn, { borderColor: c.border, opacity: current === 0 ? 0.4 : 1 }]}
            onPress={() => setCurrent((p) => Math.max(0, p - 1))}
            disabled={current === 0}
          >
            <Ionicons name="arrow-back" size={18} color={c.primary} />
            <Text style={[styles.navBtnText, { color: c.primary }]}>Prev</Text>
          </TouchableOpacity>

          {current < visibleQuestions.length - 1 ? (
            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: c.primary, borderColor: c.primary }]}
              onPress={() => setCurrent((p) => Math.min(visibleQuestions.length - 1, p + 1))}
            >
              <Text style={[styles.navBtnText, { color: "#fff" }]}>Next</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: "#059669", borderColor: "#059669" }]}
              onPress={() => handleSubmit()}
            >
              <FontAwesome5 name="check" size={14} color="#fff" />
              <Text style={[styles.navBtnText, { color: "#fff" }]}>Submit</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Always-visible Submit button (not on last question) */}
        {current < visibleQuestions.length - 1 && (
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: "#059669", borderColor: "#059669", marginBottom: 8 }]}
            onPress={() => handleSubmit()}
          >
            <FontAwesome5 name="paper-plane" size={13} color="#fff" />
            <Text style={[styles.navBtnText, { color: "#fff" }]}>Submit Exam</Text>
          </TouchableOpacity>
        )}

        {/* Question navigator mini-grid */}
        <View style={styles.miniGrid}>
          {visibleQuestions.map((_, idx) => {
            const answered = answers[visibleQuestions[idx].id] !== undefined;
            return (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.miniBox, { borderColor: c.border },
                  idx === current && { backgroundColor: c.primary },
                  answered && idx !== current && { backgroundColor: c.primary + "40" },
                ]}
                onPress={() => setCurrent(idx)}
              >
                <Text style={{ fontSize: 10, fontWeight: "700", color: idx === current ? "#fff" : c.text }}>
                  {idx + 1}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Model Answer Modal */}
      <Modal visible={showModelAnswer} transparent animationType="slide" onRequestClose={() => setShowModelAnswer(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: c.card }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="bulb" size={22} color="#F59E0B" />
              <Text style={[styles.modalTitle, { color: c.text }]}>
                {isALM ? "AI Hint / Model Answer" : "Model Answer"}
              </Text>
              <TouchableOpacity onPress={() => setShowModelAnswer(false)}>
                <Ionicons name="close" size={22} color={c.subtext} />
              </TouchableOpacity>
            </View>
            <ScrollView>
              <Text style={[styles.modalBody, { color: c.text }]}>
                {!isObjective(questions[current])
                  ? (questions[current] as EssayQuestion).modelAnswer
                  : "No model answer for objective questions."}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}


// â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const styles = StyleSheet.create({
  root: { flex: 1 },
  taskBar: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) + 8 : 12,
    paddingBottom: 12, borderBottomWidth: 1, elevation: 3,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3,
  },
  backBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: "center", alignItems: "center" },
  taskCenter: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  taskSubject: { fontSize: 14, fontWeight: "700" },
  modeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  modeBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  timerBox: {
    flexDirection: "row", alignItems: "center", gap: 4,
    borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5,
  },
  timerText: { fontSize: 14, fontWeight: "800", fontFamily: "monospace" },
  scroll: { padding: 14, paddingBottom: 40 },
  progressBar: { height: 4, borderRadius: 4, marginBottom: 6, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  progressText: { fontSize: 11, marginBottom: 14, textAlign: "right" },
  questionCard: { borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 16, elevation: 2 },
  typeBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  typeBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, flexDirection: "row", alignItems: "center", gap: 5 },
  typeBadgeText: { fontSize: 11, fontWeight: "700" },
  topicTag: { fontSize: 11, fontWeight: "600" },
  questionText: { fontSize: 16, lineHeight: 26, fontWeight: "600", marginBottom: 16 },
  optionsContainer: { gap: 8 },
  option: {
    flexDirection: "row", alignItems: "center", borderWidth: 1.5,
    borderRadius: 12, padding: 12, gap: 10,
  },
  optionKey: { width: 30, height: 30, borderRadius: 8, justifyContent: "center", alignItems: "center" },
  optionKeyText: { fontSize: 13, fontWeight: "800" },
  optionText: { fontSize: 14, lineHeight: 20 },
  explanationBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12,
  },
  explanationText: { fontSize: 13, lineHeight: 20, flex: 1 },
  essayPromptLabel: { fontSize: 13, fontWeight: "600", marginBottom: 8 },
  essayInput: {
    borderWidth: 1.5, borderRadius: 12, padding: 14, fontSize: 14,
    lineHeight: 22, minHeight: 140, textAlignVertical: "top",
  },
  modelAnswerBtn: {
    flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1.5,
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
    alignSelf: "flex-start", marginTop: 12,
  },
  modelAnswerBtnText: { fontSize: 13, fontWeight: "700" },
  navRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginBottom: 12 },
  navBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, borderWidth: 1.5, borderRadius: 14, paddingVertical: 13,
  },
  navBtnText: { fontSize: 14, fontWeight: "700" },
  miniGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center", paddingVertical: 8 },
  miniBox: { width: 30, height: 30, borderRadius: 6, borderWidth: 1, justifyContent: "center", alignItems: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 14, padding: 30 },
  emptyText: { fontSize: 14, textAlign: "center", lineHeight: 22 },
  btn: { padding: 14, borderRadius: 14, paddingHorizontal: 24 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { borderRadius: 24, padding: 22, maxHeight: "70%", elevation: 10 },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  modalTitle: { flex: 1, fontSize: 16, fontWeight: "700" },
  modalBody: { fontSize: 14, lineHeight: 24 },

  // â”€â”€ Results Screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  resultCard: {
    borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 14,
    elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4,
  },
  panelTitle: { fontSize: 16, fontWeight: "800", marginBottom: 14 },
  panelHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 14 },
  ringWrap: { alignItems: "center" },
  ringOuter: {
    width: 110, height: 110, borderRadius: 55, borderWidth: 12,
    justifyContent: "center", alignItems: "center",
  },
  ringInner: {
    width: 86, height: 86, borderRadius: 43, borderWidth: 6,
    justifyContent: "center", alignItems: "center",
  },
  ringPct: { fontSize: 24, fontWeight: "900" },
  ringLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 1 },
  scoreStats: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  scoreStat: { width: "45%", alignItems: "center", gap: 2 },
  scoreStatNum: { fontSize: 20, fontWeight: "900" },
  scoreStatLabel: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  passBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    borderRadius: 10, padding: 12,
  },
  passBannerText: { flex: 1, fontSize: 12, fontWeight: "600", lineHeight: 18 },
  topicBreakRow: { marginBottom: 10 },
  topicBreakHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  topicBreakName: { fontSize: 13, fontWeight: "600", flex: 1 },
  topicBreakPct: { fontSize: 12, fontWeight: "700" },
  barBg: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
  trapBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  emptyTrap: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTrapText: { fontSize: 13, textAlign: "center", lineHeight: 20 },
  trapCard: {
    borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10,
  },
  trapHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  trapTopic: { fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  trapQuestion: { fontSize: 13, marginBottom: 8, lineHeight: 18 },
  trapAnswerRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 },
  trapAnswerChip: { flex: 1 },
  trapAnswerLabel: { fontSize: 10, color: "#64748B", fontWeight: "600" },
  trapAnswerVal: { fontSize: 12, fontWeight: "700" },
  trapLabelText: { fontSize: 11, fontStyle: "italic" },
  timeRow: { flexDirection: "row", gap: 10 },
  timeBox: {
    flex: 1, borderRadius: 12, padding: 12, borderWidth: 1,
    alignItems: "center", gap: 4,
  },
  timeVal: { fontSize: 16, fontWeight: "800", fontFamily: "monospace" },
  timeLabel: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 4, marginBottom: 20 },
  actionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, borderWidth: 1.5, borderRadius: 14, paddingVertical: 14,
  },
  actionBtnText: { fontSize: 13, fontWeight: "700" },

  sectionSwitcher: {
    flexDirection: "row",
    borderBottomWidth: 1,
  },
  sectionTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
  },
  sectionTabText: { fontSize: 13, fontWeight: "700" },
});

