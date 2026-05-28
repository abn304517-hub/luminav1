// app/tests/jambExam.tsx — JAMB Exam Engine with WAEC-style UI
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { firestore } from "../utils/firebase";
import { useTheme } from "../utils/ThemeContext";

import { getQuestions, waitForDatabase } from "../../utils/database";
import QUESTION_IMAGES from "../../utils/questionImages";

import {
  Difficulty,
  initializeStudentModel,
  Question,
  selectNextQuestion,
  StudentModel,
  updateStudentModel,
} from "../engine/adaptiveEngine";

export interface Attempt {
  questionId: number;
  subject: string;
  topic: string;
  subtopic: string;
  isCorrect: boolean;
  timeTaken: number;
  selectedAnswer: string;
  correctAnswer: string;
  timestamp: string;
}

// ─── Trap Detection (near-miss) ───────────────────────────────────────────────
interface TrapEntry {
  question: string;
  topic: string;
  selected: string;
  correct: string;
  selectedText: string;
  correctText: string;
}

function detectTraps(questions: Question[], answers: Record<number, string>): TrapEntry[] {
  const traps: TrapEntry[] = [];
  const optionOrder = ["A", "B", "C", "D", "E"];
  questions.forEach((q) => {
    const selected = answers[q.id];
    if (!selected || !q.correctAnswer || selected === q.correctAnswer) return;
    const correctIdx = optionOrder.indexOf(q.correctAnswer);
    const selectedIdx = optionOrder.indexOf(selected);
    if (Math.abs(correctIdx - selectedIdx) === 1) {
      traps.push({
        question: q.question.slice(0, 80) + (q.question.length > 80 ? "…" : ""),
        topic: q.topic,
        selected,
        correct: q.correctAnswer,
        selectedText: q.options[selected] || selected,
        correctText: q.options[q.correctAnswer] || q.correctAnswer,
      });
    }
  });
  return traps;
}

export default function JambExam() {
  const { subjects, topics, questionCount, year, shuffle, examId, studentId, mode, totalSeconds: totalSecondsParam } = useLocalSearchParams();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const isPractice = (mode as string) !== "Exam";
  const initialTime = parseInt(totalSecondsParam as string) || 2 * 60 * 60;

  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [loadingMsg, setLoadingMsg] = useState("Preparing your exam...");
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});
  const [attempts, setAttempts] = useState<Record<number, Attempt>>({});
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [timeTaken, setTimeTaken] = useState(0);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);

  // Results state
  const [resultScore, setResultScore] = useState(0);
  const [resultCorrect, setResultCorrect] = useState(0);
  const [resultTotal, setResultTotal] = useState(0);
  const [trapReport, setTrapReport] = useState<TrapEntry[]>([]);

  const parsedSubjectsRef = useRef<string[]>([]);
  const parsedTopicsRef = useRef<Record<string, string[]>>({});
  const usedQuestionIdsRef = useRef<Set<number>>(new Set());
  const studentModelRef = useRef<StudentModel>(initializeStudentModel());
  const urgencyMapRef = useRef<Record<string, number>>({});
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const allQuestionsRef = useRef<Question[]>([]);

  // ─── Parse params ─────────────────────────────────────────────────────────
  useEffect(() => {
    try {
      parsedSubjectsRef.current = subjects ? JSON.parse(subjects as string) : [];
      parsedTopicsRef.current = topics ? JSON.parse(topics as string) : {};
      setSelectedSubject(parsedSubjectsRef.current[0] || "");
    } catch {
      parsedSubjectsRef.current = [];
      parsedTopicsRef.current = {};
    }
  }, [subjects, topics]);

  // ─── Load Questions (SQLite) ──────────────────────────────────────────────
  useEffect(() => {
    if (!selectedSubject) return;

    const loadData = async () => {
      try {
        setLoadingMsg("Loading question bank...");
        await waitForDatabase();

        setLoadingMsg("Fetching questions...");

        const subjectTopics = parsedTopicsRef.current[selectedSubject];
        const parsedYear = year && year !== "Random" ? parseInt(year as string) : undefined;

        // Cap at 50 questions max
        const requestedLimit = Math.min(parseInt(questionCount as string) || 40, 50);

        // Build filter — year exact match if selected, topic filter if set
        const filter: Parameters<typeof getQuestions>[0] = {
          subject: selectedSubject,
          year: parsedYear,
          // Only apply topic filter if topics are explicitly selected
          subtopics: subjectTopics && subjectTopics.length > 0 ? subjectTopics : undefined,
          limit: requestedLimit,
        };

        let pool = await getQuestions(filter);

        // Fallback 1: if topic filter returned nothing, try without topics
        if (pool.length === 0 && subjectTopics && subjectTopics.length > 0) {
          pool = await getQuestions({ subject: selectedSubject, year: parsedYear, limit: requestedLimit });
        }

        // Fallback 2: if specific year returned nothing, load all years
        if (pool.length === 0 && parsedYear) {
          pool = await getQuestions({ subject: selectedSubject, limit: requestedLimit });
        }

        // pool is already ORDER BY year, question_number from SQLite
        // Only shuffle if the user explicitly turned on shuffle
        if (shuffle === "true") {
          pool = [...pool].sort(() => Math.random() - 0.5);
        }

        setQuestions(pool);
        allQuestionsRef.current = pool;
        setCurrent(0);
        usedQuestionIdsRef.current.clear();
        studentModelRef.current = initializeStudentModel();
        setLoadingMsg("");
      } catch (error) {
        console.error("Failed to load questions:", error);
        setLoadingMsg("Failed to load. Please restart the app.");
        Alert.alert("Error", "Could not load questions. Please restart the app.");
      }
    };

    loadData();
  }, [selectedSubject, subjects, topics, year, shuffle, questionCount]);

  // ─── Timer ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!questions.length || submitted) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { finalize(); return 0; }
        return prev - 1;
      });
      setTimeTaken((p) => p + 1);
    }, 1000);
    return () => clearInterval(timerRef.current!);
  }, [questions, submitted]);

  const formatTime = (sec: number) => {
    const h = Math.floor(sec / 3600).toString().padStart(2, "0");
    const m = Math.floor((sec % 3600) / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  const timerColor = timeLeft < 300 ? "#EF4444" : c.primary;

  // ─── Select Answer ────────────────────────────────────────────────────────
  const selectAnswer = (q: Question, selected: string) => {
    if (answers[q.id] && !isPractice) return; // locked in exam mode
    const isCorrect = selected === q.correctAnswer;

    setAnswers((prev) => ({ ...prev, [q.id]: selected }));
    if (isPractice) setRevealed((prev) => ({ ...prev, [q.id]: true }));

    studentModelRef.current = updateStudentModel(studentModelRef.current, q, isCorrect);
    usedQuestionIdsRef.current.add(q.id);
    // Practice mode: student stays on current question; uses Prev/Next to navigate
  };

  // ─── Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = () => {
    Alert.alert("Submit Exam?", "Are you sure you want to submit?", [
      { text: "Cancel", style: "cancel" },
      { text: "Submit", style: "destructive", onPress: () => finalize() },
    ]);
  };

  const finalize = async () => {
    clearInterval(timerRef.current!);
    const correct = questions.filter((q) => answers[q.id] === q.correctAnswer).length;
    const total = questions.length;
    const score = total > 0 ? Math.round((correct / total) * 100) : 0;
    const traps = detectTraps(questions, answers);

    setResultScore(score);
    setResultCorrect(correct);
    setResultTotal(total);
    setTrapReport(traps);

    try {
      const resultData = {
        studentId, examType: "JAMB", subjects: parsedSubjectsRef.current,
        subject: selectedSubject, mode: mode || "Practice",
        score, correct, total,
        timeTaken: initialTime - timeLeft,
        trapsTriggered: traps.length,
        questions: questions.map((q) => ({
          id: q.id, topic: q.topic, subtopic: q.subtopic,
          correctAnswer: q.correctAnswer, difficulty: q.difficulty,
        })),
        answers: Object.entries(answers).reduce((acc, [k, v]) => ({ ...acc, [k]: v }), {}),
        timestamp: serverTimestamp(),
      };
      await addDoc(collection(firestore, "results"), resultData);

      const stored = await AsyncStorage.getItem(`pastResults_${studentId}`) || "[]";
      const history = JSON.parse(stored);
      history.push({
        examId: examId || Date.now().toString(),
        type: "JAMB",
        subject: selectedSubject,
        mode: mode || "Practice",
        score,
        date: new Date().toISOString(),
        questions,
        answers,
      });
      await AsyncStorage.setItem(`pastResults_${studentId}`, JSON.stringify(history));
      await AsyncStorage.setItem(`exam_${examId}_${studentId}`, JSON.stringify(resultData));
    } catch (e) {
      console.warn("Could not save to Firestore:", e);
    }
    setSubmitted(true);
  };

  // ─── RESULTS SCREEN ───────────────────────────────────────────────────────
  if (submitted && !reviewMode) {
    const jambScore = resultTotal > 0 ? Math.round((resultCorrect / resultTotal) * 400) : 0;
    const passed = jambScore >= 200;
    const scoreColor = jambScore >= 250 ? "#059669" : jambScore >= 200 ? "#F59E0B" : "#EF4444";
    const incorrect = resultTotal - resultCorrect;
    const unanswered = questions.filter((q) => !answers[q.id]).length;

    const isAdaptive = mode === "Adaptive";
    let averageKnowledge = 0;
    if (isAdaptive && studentModelRef.current.knowledgeProbability) {
      const probs = Object.values(studentModelRef.current.knowledgeProbability);
      if (probs.length > 0) {
        averageKnowledge = probs.reduce((a, b) => a + b, 0) / probs.length;
      }
    }
    const readinessPercent = Math.round(averageKnowledge * 100);

    const topicMap: Record<string, { correct: number; total: number }> = {};
    questions.forEach((q) => {
      if (!topicMap[q.topic]) topicMap[q.topic] = { correct: 0, total: 0 };
      topicMap[q.topic].total++;
      if (answers[q.id] === q.correctAnswer) topicMap[q.topic].correct++;
    });

    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]} numberOfLines={1}>
            Results — {selectedSubject}
          </Text>
          <View style={[styles.modeBadge, { backgroundColor: passed ? "#059669" : "#DC2626" }]}>
            <Text style={styles.modeBadgeText}>{passed ? "PASSED" : "FAILED"}</Text>
            <Ionicons name={passed ? "checkmark" : "close"} size={10} color="#fff" />
          </View>
        </View>

        <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Score Panel */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: scoreColor + "40" }]}>
            <Text style={[styles.panelTitle, { color: c.text }]}>Your Score</Text>
            <View style={styles.scoreRow}>
              <View style={styles.ringWrap}>
                <View style={[styles.ringOuter, { borderColor: scoreColor + "30" }]}>
                  <View style={[styles.ringInner, { borderColor: scoreColor }]}>
                    <Text style={[styles.ringPct, { color: scoreColor }]}>{jambScore}</Text>
                    <Text style={[styles.ringLabel, { color: c.subtext }]}>OUT OF 400</Text>
                  </View>
                </View>
              </View>
              <View style={styles.scoreStats}>
                {[
                  { label: "Correct", value: resultCorrect, color: "#059669", icon: "checkmark-circle" },
                  { label: "Wrong", value: incorrect, color: "#EF4444", icon: "close-circle" },
                  { label: "Skipped", value: unanswered, color: "#F59E0B", icon: "help-circle" },
                  { label: "Total", value: resultTotal, color: c.primary, icon: "list" },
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
              <FontAwesome5 name={passed ? "trophy" : "times-circle"} size={14} color={passed ? "#059669" : "#EF4444"} />
              <Text style={[styles.passBannerText, { color: passed ? "#065F46" : "#991B1B" }]}>
                {passed ? `Excellent! ${jambScore} — JAMB target achieved!` : `${jambScore} — Keep practising to reach 200+`}
              </Text>
            </View>
          </View>

          {/* AI Readiness (Adaptive Mode) */}
          {isAdaptive && (
            <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <Ionicons name="analytics-outline" size={18} color={c.primary} />
                <Text style={[styles.panelTitle, { color: c.text, marginBottom: 0 }]}>AI Exam Readiness</Text>
              </View>
              <Text style={{ color: c.text, fontSize: 13, marginBottom: 12, lineHeight: 20 }}>
                Based on your performance and learning algorithm, your overall exam readiness is tracking at:
              </Text>
              <View style={[styles.barBg, { backgroundColor: c.border, height: 12, borderRadius: 6 }]}>
                <View style={[styles.barFill, { width: `${readinessPercent}%` as any, backgroundColor: c.primary, borderRadius: 6 }]} />
              </View>
              <Text style={{ marginTop: 8, color: c.primary, fontWeight: "700", alignSelf: "flex-end", fontSize: 16 }}>
                {readinessPercent}% Ready
              </Text>
            </View>
          )}

          {/* Topic Breakdown */}
          {Object.keys(topicMap).length > 0 && (
            <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <Ionicons name="bar-chart-outline" size={18} color={c.primary} />
                <Text style={[styles.panelTitle, { color: c.text, marginBottom: 0 }]}>Topic Breakdown</Text>
              </View>
              {Object.entries(topicMap).map(([topic, stat]) => {
                const pct = Math.round((stat.correct / stat.total) * 100);
                const barColor = pct >= 70 ? "#059669" : pct >= 50 ? "#F59E0B" : "#EF4444";
                return (
                  <View key={topic} style={styles.topicBreakRow}>
                    <View style={styles.topicBreakHeader}>
                      <Text style={[styles.topicBreakName, { color: c.text }]} numberOfLines={1}>{topic}</Text>
                      <Text style={[styles.topicBreakPct, { color: barColor }]}>{pct}% ({stat.correct}/{stat.total})</Text>
                    </View>
                    <View style={[styles.barBg, { backgroundColor: c.border }]}>
                      <View style={[styles.barFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Trap Report */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.panelHeaderRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="warning-outline" size={18} color={c.primary} />
                <Text style={[styles.panelTitle, { color: c.text, marginBottom: 0 }]}>Trap Report</Text>
              </View>
              <View style={[styles.trapBadge, { backgroundColor: trapReport.length > 0 ? "#FEE2E2" : "#D1FAE5" }]}>
                <Text style={{ fontSize: 11, fontWeight: "800", color: trapReport.length > 0 ? "#991B1B" : "#065F46" }}>
                  {trapReport.length} near-miss{trapReport.length !== 1 ? "es" : ""}
                </Text>
              </View>
            </View>
            {trapReport.length === 0 ? (
              <View style={styles.emptyTrap}>
                <Ionicons name="shield-checkmark" size={32} color="#059669" />
                <Text style={[styles.emptyTrapText, { color: c.subtext }]}>No near-miss traps detected!</Text>
              </View>
            ) : (
              trapReport.map((trap, i) => (
                <View key={i} style={[styles.trapCard, { borderColor: "#FCA5A5", backgroundColor: "#FFF5F5" }]}>
                  <View style={styles.trapHeader}>
                    <Ionicons name="warning" size={14} color="#EF4444" />
                    <Text style={[styles.trapTopic, { color: "#991B1B" }]}>{trap.topic}</Text>
                  </View>
                  <Text style={[styles.trapQuestion, { color: "#1E293B" }]} numberOfLines={2}>&quot;{trap.question}&quot;</Text>
                  <View style={styles.trapAnswerRow}>
                    <View style={styles.trapAnswerChip}>
                      <Text style={styles.trapAnswerLabel}>You chose:</Text>
                      <Text style={[styles.trapAnswerVal, { color: "#EF4444" }]}>{trap.selected}. {trap.selectedText}</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={14} color="#64748B" />
                    <View style={styles.trapAnswerChip}>
                      <Text style={styles.trapAnswerLabel}>Correct:</Text>
                      <Text style={[styles.trapAnswerVal, { color: "#059669" }]}>{trap.correct}. {trap.correctText}</Text>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Time Stats */}
          <View style={[styles.resultCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <Ionicons name="time-outline" size={18} color={c.primary} />
              <Text style={[styles.panelTitle, { color: c.text, marginBottom: 0 }]}>Time Analysis</Text>
            </View>
            <View style={styles.timeRow}>
              {[
                { label: "Time Taken", value: formatTime(timeTaken) },
                { label: "Time Left", value: formatTime(timeLeft) },
                { label: "Avg/Question", value: resultTotal > 0 ? `${Math.round(timeTaken / resultTotal)}s` : "—" },
              ].map((t) => (
                <View key={t.label} style={[styles.timeBox, { backgroundColor: c.surface, borderColor: c.border }]}>
                  <Text style={[styles.timeVal, { color: c.text }]}>{t.value}</Text>
                  <Text style={[styles.timeLabel, { color: c.subtext }]}>{t.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: c.surface, borderColor: c.border }]}
              onPress={() => router.replace("/dashboard" as any)}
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

  // ─── REVIEW MODE ─────────────────────────────────────────────────────────
  if (submitted && reviewMode) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <TouchableOpacity onPress={() => setReviewMode(false)} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={c.primary} />
          </TouchableOpacity>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]} numberOfLines={1}>
            Review — {selectedSubject}
          </Text>
          <View style={[styles.modeBadge, { backgroundColor: "#7C3AED" }]}>
            <Text style={styles.modeBadgeText}>REVIEW</Text>
          </View>
        </View>

        {/* ─── Subject Tabs ─── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={[styles.subjectTabsBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}
          contentContainerStyle={styles.subjectTabsContent}
        >
          {parsedSubjectsRef.current.map((subj) => (
            <TouchableOpacity
              key={subj}
              style={[
                styles.subjectTab,
                selectedSubject === subj && { borderBottomColor: c.primary, borderBottomWidth: 2 },
              ]}
              onPress={() => setSelectedSubject(subj)}
            >
              <Text style={[
                styles.subjectTabText,
                { color: selectedSubject === subj ? c.primary : c.subtext },
              ]}>
                {subj}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll}>
          {questions.map((q, idx) => {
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
                <Text style={[styles.questionText, { color: c.text }]}>{idx + 1}. {q.question}</Text>
                <View style={styles.optionsContainer}>
                  {Object.entries(q.options).map(([key, value]) => {
                    const isCorrectOpt = key === q.correctAnswer;
                    const isSelectedOpt = key === selected;
                    return (
                      <View key={key} style={[
                        styles.option,
                        { borderColor: c.border, backgroundColor: c.surface },
                        isCorrectOpt && { borderColor: "#059669", backgroundColor: "#D1FAE5" },
                        isSelectedOpt && !isCorrectOpt && { borderColor: "#EF4444", backgroundColor: "#FEE2E2" },
                      ]}>
                        <View style={[styles.optionKey, {
                          backgroundColor: isCorrectOpt ? "#059669" : isSelectedOpt ? "#EF4444" : c.border + "50"
                        }]}>
                          <Text style={[styles.optionKeyText, { color: (isCorrectOpt || isSelectedOpt) ? "#fff" : c.text }]}>{key}</Text>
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
            style={[styles.navBtn, { backgroundColor: c.primary, borderColor: c.primary, marginBottom: 20 }]}
            onPress={() => setReviewMode(false)}
          >
            <Text style={[styles.navBtnText, { color: "#fff" }]}>Back to Results</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─── EXAM SCREEN ──────────────────────────────────────────────────────────
  const q = questions[current];
  if (!q) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={c.primary} />
          </TouchableOpacity>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]}>Loading...</Text>
        </View>
        <View style={[styles.center, { backgroundColor: c.background }]}>
          <Ionicons name="hourglass-outline" size={40} color={c.primary} />
          <Text style={[styles.emptyText, { color: c.text, fontWeight: "600" }]}>
            {loadingMsg || "Preparing your exam..."}
          </Text>
          <Text style={[styles.emptyText, { color: c.subtext, fontSize: 12, marginTop: 4 }]}>
            {loadingMsg === "Loading question bank..."
              ? "First launch — seeding questions. This takes ~5 seconds."
              : "Almost ready..."}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.surface }]}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
      {/* ─── Task Bar ─── */}
      <View style={[styles.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={c.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[styles.taskSubject, { color: c.text, flex: 1 }]} numberOfLines={1}>
            {selectedSubject}
          </Text>
          <View style={[styles.modeBadge, { backgroundColor: isPractice ? "#059669" : "#DC2626" }]}>
            <Text style={styles.modeBadgeText}>{isPractice ? "PRACTICE" : "EXAM"}</Text>
          </View>
        </View>
        <View style={[styles.timerBox, { borderColor: timerColor }]}>
          <Ionicons name="time-outline" size={14} color={timerColor} />
          <Text style={[styles.timerText, { color: timerColor }]}>{formatTime(timeLeft)}</Text>
        </View>
      </View>

      {/* ─── Subject Tabs ─── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.subjectTabsBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}
        contentContainerStyle={styles.subjectTabsContent}
      >
        {parsedSubjectsRef.current.map((subj) => {
          const isActive = selectedSubject === subj;
          return (
            <TouchableOpacity
              key={subj}
              style={[
                styles.subjectTab,
                isActive
                  ? { backgroundColor: c.primary + "18", borderColor: c.primary }
                  : { borderColor: "transparent" },
              ]}
              onPress={() => setSelectedSubject(subj)}
            >
              <Text
                style={[styles.subjectTabText, { color: isActive ? c.primary : c.subtext }]}
                numberOfLines={1}
              >
                {subj}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Progress Bar */}
        <View style={[styles.progressBar, { backgroundColor: c.border }]}>
          <View style={[styles.progressFill, {
            width: `${((current + 1) / questions.length) * 100}%` as any,
            backgroundColor: c.primary,
          }]} />
        </View>
        <Text style={[styles.progressText, { color: c.subtext }]}>
          Question {current + 1} of {questions.length}
        </Text>

        {/* Question Card */}
        <View style={[styles.questionCard, { backgroundColor: c.card, borderColor: c.border }]}>
          {/* Topic badge — always shown; difficulty only in Exam mode */}
          <View style={styles.typeBadgeRow}>
            <View style={[styles.topicBadge, { backgroundColor: c.primary + "18" }]}>
              <Text style={[styles.topicBadgeText, { color: c.primary }]}>{q.topic}</Text>
            </View>
            {!isPractice && (
              <View style={[styles.diffBadge, {
                backgroundColor:
                  q.difficulty === "hard" ? "#FEE2E2" :
                    q.difficulty === "medium" ? "#FEF3C7" : "#D1FAE5"
              }]}>
                <Text style={[styles.diffBadgeText, {
                  color: q.difficulty === "hard" ? "#991B1B" : q.difficulty === "medium" ? "#92400E" : "#065F46"
                }]}>
                  {q.difficulty}
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.questionText, { color: c.text }]}>
            {current + 1}. {q.question}
          </Text>

          {/* Diagram — shown above options with icon header */}
          {q.images && q.images.length > 0 && (
            <View style={[styles.figureContainer, { borderColor: c.primary + "40", backgroundColor: c.surface }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                <Ionicons name="image-outline" size={16} color={c.primary} />
                <Text style={[styles.figureCaption, { color: c.primary, fontWeight: "700", fontStyle: "normal" }]}>
                  Diagram for this question
                </Text>
              </View>
              {q.images.map((imgPath, idx) => {
                const src = QUESTION_IMAGES[imgPath];
                if (!src) return null;
                return (
                  <View key={idx} style={{ width: "100%" }}>
                    {idx > 0 && <View style={{ height: 8 }} />}
                    <Image source={src} style={styles.figureImage} resizeMode="contain" />
                  </View>
                );
              })}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
                <Ionicons name="information-circle-outline" size={13} color={c.subtext} />
                <Text style={[styles.figureCaption, { color: c.subtext }]}>
                  Refer to the diagram above when answering
                </Text>
              </View>
            </View>
          )}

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
                  onPress={() => selectAnswer(q, key)}
                >
                  <View style={[styles.optionKey, { backgroundColor: selected ? c.primary : c.border + "50" }]}>
                    <Text style={[styles.optionKeyText, { color: selected ? "#fff" : c.text }]}>{key}</Text>
                  </View>
                  <Text style={[styles.optionText, { color: c.text, flex: 1 }]}>{value}</Text>
                </TouchableOpacity>
              );
            })}

            {/* Explanation Dropdown — always visible in Practice Mode */}
            {isPractice && (
              <View style={{ marginTop: 12 }}>
                <TouchableOpacity
                  onPress={() => setShowExplanation(p => ({ ...p, [q.id]: !p[q.id] }))}
                  style={[
                    styles.explanationToggle,
                    { backgroundColor: c.primary + "18", borderColor: c.primary + "40" },
                  ]}
                >
                  <Ionicons
                    name={showExplanation[q.id] ? "chevron-up-circle-outline" : "chevron-down-circle-outline"}
                    size={18}
                    color={c.primary}
                  />
                  <Text style={{ color: c.primary, fontWeight: "700", fontSize: 14 }}>
                    {showExplanation[q.id] ? "Hide Explanation" : "View Explanation"}
                  </Text>
                </TouchableOpacity>

                {showExplanation[q.id] && (
                  <View style={[
                    styles.explanationBox,
                    {
                      backgroundColor: !answers[q.id]
                        ? c.surface
                        : answers[q.id] === q.correctAnswer ? "#DCFCE7" : "#FEF2F2",
                      borderColor: !answers[q.id]
                        ? c.border
                        : answers[q.id] === q.correctAnswer ? "#86EFAC" : "#FECACA",
                    },
                  ]}>
                    {/* Header — shows result if answered, neutral if not */}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                      <Ionicons
                        name={
                          !answers[q.id] ? "bulb-outline"
                          : answers[q.id] === q.correctAnswer ? "checkmark-circle" : "close-circle"
                        }
                        size={20}
                        color={
                          !answers[q.id] ? c.primary
                          : answers[q.id] === q.correctAnswer ? "#16A34A" : "#DC2626"
                        }
                      />
                      <Text style={{
                        fontWeight: "800", fontSize: 14,
                        color: !answers[q.id]
                          ? c.primary
                          : answers[q.id] === q.correctAnswer ? "#15803D" : "#B91C1C",
                      }}>
                        {!answers[q.id]
                          ? `Answer: ${q.correctAnswer ?? "Not yet set"}`
                          : answers[q.id] === q.correctAnswer
                            ? "Correct! Well done."
                            : `Wrong — Correct answer: ${q.correctAnswer}`}
                      </Text>
                    </View>

                    {/* Explanation text */}
                    <Text style={[
                      styles.explanationText,
                      {
                        color: !answers[q.id]
                          ? c.text
                          : answers[q.id] === q.correctAnswer ? "#166534" : "#991B1B",
                      },
                    ]}>
                      {q.explanation
                        ? q.explanation
                        : `The correct answer is ${q.correctAnswer ?? "unknown"}: ${
                            q.correctAnswer && q.options[q.correctAnswer]
                              ? q.options[q.correctAnswer]
                              : ""
                          }. Review your notes on ${q.subtopic || "this topic"} for deeper understanding.`}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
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

          {current < questions.length - 1 ? (
            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: c.primary, borderColor: c.primary }]}
              onPress={() => setCurrent((p) => Math.min(questions.length - 1, p + 1))}
            >
              <Text style={[styles.navBtnText, { color: "#fff" }]}>Next</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: "#059669", borderColor: "#059669" }]}
              onPress={handleSubmit}
            >
              <FontAwesome5 name="check" size={14} color="#fff" />
              <Text style={[styles.navBtnText, { color: "#fff" }]}>Submit</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Always-visible submit */}
        {current < questions.length - 1 && (
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: "#059669", borderColor: "#059669", marginBottom: 8 }]}
            onPress={handleSubmit}
          >
            <FontAwesome5 name="paper-plane" size={13} color="#fff" />
            <Text style={[styles.navBtnText, { color: "#fff" }]}>Submit Exam</Text>
          </TouchableOpacity>
        )}

        {/* Mini navigator grid */}
        <View style={styles.miniGrid}>
          {questions.map((_, idx) => {
            const answered = answers[questions[idx].id] !== undefined;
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
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },
  taskBar: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) + 8 : 12,
    paddingBottom: 12, gap: 10, borderBottomWidth: 1, elevation: 3,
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
  subjectTabsBar: { borderBottomWidth: 1, maxHeight: 48 },
  subjectTabsContent: { paddingHorizontal: 10, alignItems: "center", gap: 6 },
  subjectTab: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    borderWidth: 1.5, maxWidth: 130,
  },
  subjectTabText: { fontSize: 12, fontWeight: "700" },
  scroll: { padding: 14, paddingBottom: 40 },
  progressBar: { height: 4, borderRadius: 4, marginBottom: 6, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  progressText: { fontSize: 11, marginBottom: 14, textAlign: "right" },
  questionCard: { borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 16, elevation: 2 },
  typeBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  topicBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  topicBadgeText: { fontSize: 11, fontWeight: "700" },
  diffBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  diffBadgeText: { fontSize: 10, fontWeight: "700", textTransform: "uppercase" },
  topicTag: { fontSize: 11, fontWeight: "600", flex: 1 },
  questionText: { fontSize: 16, lineHeight: 26, fontWeight: "600", marginBottom: 16 },
  optionsContainer: { gap: 8 },
  option: {
    flexDirection: "row", alignItems: "center", borderWidth: 1.5,
    borderRadius: 12, padding: 12, gap: 10,
  },
  optionKey: { width: 30, height: 30, borderRadius: 8, justifyContent: "center", alignItems: "center" },
  optionKeyText: { fontSize: 13, fontWeight: "800" },
  optionText: { fontSize: 14, lineHeight: 20 },
  explanationToggle: {
    flexDirection: "row", alignItems: "center", gap: 8,
    borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
    marginBottom: 8,
  },
  explanationBox: {
    borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 4,
  },
  explanationText: { fontSize: 13, lineHeight: 21 },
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

  // Figure/diagram display
  figureContainer: {
    borderWidth: 1.5, borderRadius: 14, padding: 12, marginBottom: 16,
    alignItems: "center", width: "100%",
  },
  figureImage: {
    width: "100%", height: 240, borderRadius: 10,
  },
  figureCaption: {
    fontSize: 11, fontStyle: "italic", textAlign: "center",
  },

  // Results
  resultCard: {
    borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 14, elevation: 2,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  panelTitle: { fontSize: 16, fontWeight: "800", marginBottom: 14 },
  panelHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 14 },
  ringWrap: { alignItems: "center" },
  ringOuter: { width: 110, height: 110, borderRadius: 55, borderWidth: 12, justifyContent: "center", alignItems: "center" },
  ringInner: { width: 86, height: 86, borderRadius: 43, borderWidth: 6, justifyContent: "center", alignItems: "center" },
  ringPct: { fontSize: 24, fontWeight: "900" },
  ringLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 1 },
  scoreStats: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  scoreStat: { width: "45%", alignItems: "center", gap: 2 },
  scoreStatNum: { fontSize: 20, fontWeight: "900" },
  scoreStatLabel: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  passBanner: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, padding: 12 },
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
  trapCard: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
  trapHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  trapTopic: { fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  trapQuestion: { fontSize: 13, marginBottom: 8, lineHeight: 18 },
  trapAnswerRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 },
  trapAnswerChip: { flex: 1 },
  trapAnswerLabel: { fontSize: 10, color: "#64748B", fontWeight: "600" },
  trapAnswerVal: { fontSize: 12, fontWeight: "700" },
  timeRow: { flexDirection: "row", gap: 10 },
  timeBox: { flex: 1, borderRadius: 12, padding: 12, borderWidth: 1, alignItems: "center", gap: 4 },
  timeVal: { fontSize: 16, fontWeight: "800", fontFamily: "monospace" },
  timeLabel: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 4, marginBottom: 20 },
  actionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, borderWidth: 1.5, borderRadius: 14, paddingVertical: 14,
  },
  actionBtnText: { fontSize: 13, fontWeight: "700" },
});