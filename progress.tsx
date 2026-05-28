// app/tests/progress.tsx — Full Performance Dashboard (8 Panels)
import {
  FontAwesome5,
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { analyzePerformance, ExamResult } from "../engine/analyticsEngine";
import { firestore } from "../utils/firebase";
import { useTheme } from "../utils/ThemeContext";

// ─── Tab Definitions with icons ───────────────────────────────────────────────
const TABS: { label: string; iconLib: string; iconName: string }[] = [
  { label: "Overview",  iconLib: "Ionicons",     iconName: "home-outline" },
  { label: "Subjects",  iconLib: "Ionicons",     iconName: "book-outline" },
  { label: "Topics",    iconLib: "Ionicons",     iconName: "layers-outline" },
  { label: "Traps",     iconLib: "MaterialCommunityIcons", iconName: "target" },
  { label: "Time",      iconLib: "Ionicons",     iconName: "time-outline" },
  { label: "Trend",     iconLib: "Ionicons",     iconName: "trending-up-outline" },
  { label: "Actions",   iconLib: "Ionicons",     iconName: "flash-outline" },
  { label: "Concepts",  iconLib: "Ionicons",     iconName: "bulb-outline" },
];

// ─── Section Header with vector icon ─────────────────────────────────────────
function SectionHeader({
  iconLib,
  iconName,
  title,
  color,
}: {
  iconLib: string;
  iconName: string;
  title: string;
  color?: string;
}) {
  const iconColor = color || "#1E3A8A";
  const size = 18;
  const icon =
    iconLib === "FontAwesome5" ? (
      <FontAwesome5 name={iconName as any} size={size} color={iconColor} />
    ) : iconLib === "MaterialIcons" ? (
      <MaterialIcons name={iconName as any} size={size} color={iconColor} />
    ) : iconLib === "MaterialCommunityIcons" ? (
      <MaterialCommunityIcons name={iconName as any} size={size} color={iconColor} />
    ) : (
      <Ionicons name={iconName as any} size={size} color={iconColor} />
    );

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
      {icon}
      <Text style={{ fontSize: 15, fontWeight: "800", color: "#1E3A8A" }}>{title}</Text>
    </View>
  );
}

// ─── Tab Icon renderer ────────────────────────────────────────────────────────
function TabIcon({
  iconLib,
  iconName,
  size,
  color,
}: {
  iconLib: string;
  iconName: string;
  size: number;
  color: string;
}) {
  if (iconLib === "MaterialCommunityIcons")
    return <MaterialCommunityIcons name={iconName as any} size={size} color={color} />;
  if (iconLib === "FontAwesome5")
    return <FontAwesome5 name={iconName as any} size={size} color={color} />;
  if (iconLib === "MaterialIcons")
    return <MaterialIcons name={iconName as any} size={size} color={color} />;
  return <Ionicons name={iconName as any} size={size} color={color} />;
}

// ─── Mini Bar Chart Component ─────────────────────────────────────────────────
function MiniBar({
  value,
  maxValue,
  color,
  label,
}: {
  value: number;
  maxValue: number;
  color: string;
  label: string;
}) {
  const pct = maxValue > 0 ? Math.min((value / maxValue) * 100, 100) : 0;
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#475569" }} numberOfLines={1}>
          {label}
        </Text>
        <Text style={{ fontSize: 12, fontWeight: "800", color }}>{value}%</Text>
      </View>
      <View style={{ height: 8, backgroundColor: "#E2E8F0", borderRadius: 4, overflow: "hidden" }}>
        <View
          style={{ width: `${pct}%`, height: "100%", backgroundColor: color, borderRadius: 4 }}
        />
      </View>
    </View>
  );
}

// ─── Trend Chart (simple bar) ─────────────────────────────────────────────────
function TrendChart({
  data,
  color,
}: {
  data: { week: number; score: number }[];
  color: string;
}) {
  const max = Math.max(...data.map((d) => d.score), 1);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", height: 80, gap: 4 }}>
      {data.slice(-10).map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: "center" }}>
          <View
            style={{
              width: "80%",
              height: Math.max((d.score / max) * 70, 4),
              backgroundColor: color,
              borderRadius: 3,
              opacity: 0.7 + (i / data.length) * 0.3,
            }}
          />
          <Text style={{ fontSize: 8, color: "#94A3B8", marginTop: 2 }}>{d.week}</Text>
        </View>
      ))}
    </View>
  );
}

// ─── Readiness Ring ───────────────────────────────────────────────────────────
function ReadinessRing({ score, color }: { score: number; color: string }) {
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <View style={[ringStyles.outer, { borderColor: color + "30" }]}>
        <View style={[ringStyles.mid, { borderColor: color + "70" }]}>
          <View style={[ringStyles.inner, { borderColor: color }]}>
            <Text style={[ringStyles.num, { color }]}>{score}</Text>
            <Text style={ringStyles.label}>/ 100</Text>
          </View>
        </View>
      </View>
      <Text style={{ fontSize: 11, color: "#64748B", marginTop: 8, fontWeight: "600" }}>
        READINESS SCORE
      </Text>
    </View>
  );
}

const ringStyles = StyleSheet.create({
  outer: {
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  mid: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  inner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  num: { fontSize: 28, fontWeight: "900" },
  label: { fontSize: 10, color: "#64748B", fontWeight: "700" },
});

// ─── Expandable Topic Row ─────────────────────────────────────────────────────
function TopicRow({
  topic,
  score,
  subtopics,
  themeColors,
}: {
  topic: string;
  score: number;
  subtopics: Record<string, number>;
  themeColors: any;
}) {
  const [expanded, setExpanded] = useState(false);
  const color = score >= 70 ? "#059669" : score >= 50 ? "#F59E0B" : "#EF4444";
  const subs = Object.entries(subtopics || {});

  return (
    <View style={{ marginBottom: 8 }}>
      <TouchableOpacity
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 12,
          borderRadius: 12,
          backgroundColor: themeColors.surface,
          borderWidth: 1,
          borderColor: themeColors.border,
        }}
        onPress={() => setExpanded((e) => !e)}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{ fontSize: 13, fontWeight: "700", color: themeColors.text }}
            numberOfLines={1}
          >
            {topic}
          </Text>
          <View
            style={{
              height: 6,
              backgroundColor: themeColors.border,
              borderRadius: 3,
              marginTop: 6,
              overflow: "hidden",
            }}
          >
            <View
              style={{ width: `${score}%`, height: "100%", backgroundColor: color, borderRadius: 3 }}
            />
          </View>
        </View>
        <View style={{ alignItems: "flex-end", marginLeft: 12, gap: 2 }}>
          <Text style={{ fontSize: 14, fontWeight: "900", color }}>{score}%</Text>
          {subs.length > 0 && (
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color={themeColors.subtext}
            />
          )}
        </View>
      </TouchableOpacity>
      {expanded && subs.length > 0 && (
        <View style={{ paddingLeft: 16, paddingTop: 4 }}>
          {subs.map(([sub, subScore]) => {
            const sc = subScore as number;
            const sc2 = sc >= 70 ? "#059669" : sc >= 50 ? "#F59E0B" : "#EF4444";
            return (
              <View key={sub} style={{ marginBottom: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text
                    style={{ fontSize: 11, color: themeColors.subtext }}
                    numberOfLines={1}
                  >
                    {sub}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: sc2 }}>{sc}%</Text>
                </View>
                <View
                  style={{
                    height: 4,
                    backgroundColor: themeColors.border,
                    borderRadius: 2,
                    marginTop: 3,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${sc}%`,
                      height: "100%",
                      backgroundColor: sc2,
                      borderRadius: 2,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ─── Study-plan action helpers (no emojis) ────────────────────────────────────
function studyAction(topic: string, score: number): { text: string; icon: string; iconColor: string } {
  if (score < 40)
    return {
      text: `Critical — Do 15+ ${topic} questions daily`,
      icon: "alert-circle",
      iconColor: "#EF4444",
    };
  if (score < 60)
    return {
      text: `Needs work — Do 10 ${topic} questions`,
      icon: "refresh-circle",
      iconColor: "#F59E0B",
    };
  return {
    text: `Review ${topic} once a week`,
    icon: "checkmark-circle",
    iconColor: "#059669",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
export default function Progress() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [analysis, setAnalysis] = useState<any>(null);
  const [studentName, setStudentName] = useState("Student");
  const [interventions, setInterventions] = useState<any[]>([]);
  const [allExams, setAllExams] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        if (!studentId) return;

        // Fetch student name from Firestore
        const snap = await getDocs(
          query(collection(firestore, "students"), where("studentId", "==", studentId))
        );
        if (!snap.empty) {
          const d = snap.docs[0].data();
          setStudentName(`${d.firstName} ${d.surname}`);
        }

        // Load results from Firestore
        const resultsSnap = await getDocs(
          query(collection(firestore, "results"), where("studentId", "==", studentId))
        );
        const fsExams: ExamResult[] = resultsSnap.docs.map((d) => {
          const data = d.data();
          return {
            score: data.score || 0,
            date: data.timestamp?.toDate?.()?.toISOString() || new Date().toISOString(),
            questions: data.questions || [],
            answers: data.answers || {},
            subject: data.subject,
            trapsCount: data.trapsTriggered || 0,
          } as ExamResult;
        });

        // Merge with local AsyncStorage
        const stored = (await AsyncStorage.getItem(`pastResults_${studentId}`)) || "[]";
        const localExams: ExamResult[] = JSON.parse(stored);
        const combined = [...localExams, ...fsExams];

        // Deduplicate by date+score
        const seen = new Set<string>();
        const deduped = combined.filter((e) => {
          const key = `${e.date}_${e.score}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        setAllExams(deduped);
        const result = analyzePerformance(deduped);
        setAnalysis(result);

        const interventionData = await AsyncStorage.getItem(`interventions_${studentId}`);
        if (interventionData) setInterventions(JSON.parse(interventionData));
      } catch (err) {
        console.error("Progress load error:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [studentId]);

  // ─── Loading State ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={[S.safeArea, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <TopBar
          title="Performance"
          onBack={() => router.back()}
          c={c}
          badge={null}
        />
        <View style={[S.center, { backgroundColor: c.background }]}>
          <FontAwesome5 name="chart-line" size={40} color={c.subtext} />
          <Text style={[S.emptyText, { color: c.subtext }]}>Crunching your stats...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Empty State ───────────────────────────────────────────────────────────
  if (!analysis || allExams.length === 0) {
    return (
      <SafeAreaView style={[S.safeArea, { backgroundColor: c.surface }]}>
        <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
        <TopBar
          title="Performance"
          onBack={() => router.back()}
          c={c}
          badge={null}
        />
        <View style={[S.center, { backgroundColor: c.background }]}>
          <Ionicons name="bar-chart-outline" size={52} color={c.subtext} />
          <Text style={[S.emptyText, { color: c.subtext }]}>
            No performance data yet.{"\n"}Complete a WAEC or JAMB exam to see your analytics.
          </Text>
          <TouchableOpacity
            style={[S.btn, { backgroundColor: c.primary }]}
            onPress={() => router.back()}
          >
            <Ionicons name="pencil-outline" size={16} color="#fff" />
            <Text style={[S.btnText, { marginLeft: 8 }]}>Take an Exam</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Computed metrics ──────────────────────────────────────────────────────
  const readinessScore = Math.round(
    analysis.averageScore * 0.6 +
      analysis.topicAccuracy * 0.3 +
      analysis.correctRatio * 100 * 0.1
  );
  const jambPrediction = Math.round((readinessScore / 100) * 400);
  const readinessColor =
    readinessScore >= 75 ? "#059669" : readinessScore >= 50 ? "#F59E0B" : "#EF4444";
  const trendIcon =
    analysis.trend === "Improving"
      ? "trending-up"
      : analysis.trend === "Declining"
      ? "trending-down"
      : "remove";
  const trendColor =
    analysis.trend === "Improving"
      ? "#059669"
      : analysis.trend === "Declining"
      ? "#EF4444"
      : "#F59E0B";

  const topicEntries = Object.entries(analysis.topicsPerformance as Record<string, number>);
  const sortedTopics = [...topicEntries].sort((a, b) => (a[1] as number) - (b[1] as number));
  const weakTopics = sortedTopics.slice(0, 5);
  const strongTopics = [...topicEntries]
    .sort((a, b) => (b[1] as number) - (a[1] as number))
    .slice(0, 5);

  // Trap analysis
  const trapCounts: Record<string, number> = {};
  allExams.forEach((e: any) => {
    if (e.trapsCount) {
      const sub = e.subject || "General";
      trapCounts[sub] = (trapCounts[sub] || 0) + e.trapsCount;
    }
  });
  const totalTraps = Object.values(trapCounts).reduce((a, b) => a + b, 0);

  // Time analytics
  const avgTime =
    allExams.length > 0
      ? Math.round(
          allExams.reduce((a: number, e: any) => a + (e.timeTaken || 120), 0) / allExams.length
        )
      : 0;
  const avgTimePerQ =
    analysis.subtopicAttempts > 0
      ? Math.round(avgTime / Math.max(analysis.subtopicAttempts, 1))
      : 0;

  // Study plan (no emojis)
  const studyPlan = weakTopics.map(([topic, score]) => ({
    topic,
    score: score as number,
    ...studyAction(topic, score as number),
    priority: (score as number) < 40 ? "HIGH" : (score as number) < 60 ? "MED" : "LOW",
  }));

  // Concepts to reinforce
  const concepts = weakTopics.slice(0, 4).map(([topic, score]) => ({
    topic,
    score: score as number,
    tip: `Master the core formulae/definitions for ${topic}. Use past questions to test yourself.`,
  }));

  // ─── Readiness banner text/icon (no emojis) ───────────────────────────────
  const bannerData =
    readinessScore >= 75
      ? {
          text: "You're exam-ready! Keep maintaining your performance.",
          icon: "checkmark-done-circle" as const,
          bg: "#D1FAE5",
          textColor: "#065F46",
          iconColor: "#059669",
        }
      : readinessScore >= 50
      ? {
          text: "Getting there! Focus on your weak topics to hit 75%.",
          icon: "book-outline" as const,
          bg: "#FEF3C7",
          textColor: "#92400E",
          iconColor: "#D97706",
        }
      : {
          text: "Intensive revision needed. Target your weak areas daily.",
          icon: "flash-outline" as const,
          bg: "#FEE2E2",
          textColor: "#991B1B",
          iconColor: "#EF4444",
        };

  // ─── Tab content renderer ──────────────────────────────────────────────────
  const renderTab = () => {
    switch (activeTab) {
      // ── 1. Overview ────────────────────────────────────────────────────────
      case 0:
        return (
          <View>
            {/* Readiness card */}
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <SectionHeader
                iconLib="Ionicons"
                iconName="podium-outline"
                title="Overview / Summary"
              />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
                <ReadinessRing score={readinessScore} color={readinessColor} />
                <View style={{ flex: 1, gap: 10 }}>
                  {[
                    {
                      label: "Avg Score",
                      value: `${analysis.averageScore}%`,
                      iconLib: "Ionicons",
                      iconName: "star",
                      color: "#F59E0B",
                    },
                    {
                      label: "JAMB Pred.",
                      value: `${jambPrediction}/400`,
                      iconLib: "FontAwesome5",
                      iconName: "graduation-cap",
                      color: c.primary,
                    },
                    {
                      label: "Exams Done",
                      value: String(allExams.length),
                      iconLib: "Ionicons",
                      iconName: "clipboard-outline",
                      color: "#7C3AED",
                    },
                    {
                      label: "Trend",
                      value: analysis.trend,
                      iconLib: "Ionicons",
                      iconName: trendIcon,
                      color: trendColor,
                    },
                  ].map((stat) => (
                    <View
                      key={stat.label}
                      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                    >
                      <TabIcon
                        iconLib={stat.iconLib}
                        iconName={stat.iconName}
                        size={14}
                        color={stat.color}
                      />
                      <Text style={{ fontSize: 11, color: c.subtext, flex: 1 }}>
                        {stat.label}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: stat.color }}>
                        {stat.value}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Status banner without emojis */}
              <View style={[S.statusBanner, { backgroundColor: bannerData.bg }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Ionicons name={bannerData.icon} size={16} color={bannerData.iconColor} />
                  <Text
                    style={[S.statusBannerText, { color: bannerData.textColor, flex: 1 }]}
                  >
                    {bannerData.text}
                  </Text>
                </View>
              </View>
            </View>

            {/* Quick stats row */}
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
              {[
                {
                  label: "Correct Rate",
                  value: `${Math.round(analysis.correctRatio * 100)}%`,
                  color: "#059669",
                },
                {
                  label: "Topic Acc.",
                  value: `${Math.round(analysis.topicAccuracy)}%`,
                  color: c.primary,
                },
                { label: "Traps Hit", value: String(totalTraps), color: "#EF4444" },
              ].map((s) => (
                <View
                  key={s.label}
                  style={[S.miniStatCard, { backgroundColor: c.card, borderColor: c.border }]}
                >
                  <Text style={[S.miniStatVal, { color: s.color }]}>{s.value}</Text>
                  <Text style={[S.miniStatLabel, { color: c.subtext }]}>{s.label}</Text>
                </View>
              ))}
            </View>

            {/* Teacher interventions */}
            {interventions.length > 0 && (
              <View
                style={[S.card, { backgroundColor: "#FEF3C7", borderColor: "#F59E0B" }]}
              >
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}
                >
                  <Ionicons name="notifications" size={16} color="#D97706" />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#92400E" }}>
                    Teacher Interventions
                  </Text>
                </View>
                {interventions.slice(-3).map((iv, i) => (
                  <View
                    key={i}
                    style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, marginBottom: 4 }}
                  >
                    <Ionicons name="alert-circle-outline" size={13} color="#78350F" style={{ marginTop: 2 }} />
                    <Text style={{ fontSize: 12, color: "#78350F", flex: 1 }}>{iv.message}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );

      // ── 2. Subject Breakdown ──────────────────────────────────────────────
      case 1:
        return (
          <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <SectionHeader
              iconLib="Ionicons"
              iconName="book-outline"
              title="Subject-wise Breakdown"
            />
            {Object.entries(analysis.subjectsPerformance as Record<string, number>).length ===
            0 ? (
              <Text
                style={[
                  S.emptyText,
                  { color: c.subtext, textAlign: "center", paddingVertical: 20 },
                ]}
              >
                Not enough data. Complete more exams.
              </Text>
            ) : (
              Object.entries(analysis.subjectsPerformance as Record<string, number>)
                .sort((a, b) => (b[1] as number) - (a[1] as number))
                .map(([subj, score]) => {
                  const sc = score as number;
                  const col = sc >= 70 ? "#059669" : sc >= 50 ? "#F59E0B" : "#EF4444";
                  return (
                    <MiniBar key={subj} value={sc} maxValue={100} color={col} label={subj} />
                  );
                })
            )}
          </View>
        );

      // ── 3. Topics ──────────────────────────────────────────────────────────
      case 2:
        return (
          <View>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <SectionHeader
                iconLib="Ionicons"
                iconName="layers-outline"
                title="Topic & Subtopic Analysis"
              />
              <Text style={[S.sectionNote, { color: c.subtext }]}>
                Tap a topic to see subtopic breakdown
              </Text>
              {sortedTopics.length === 0 ? (
                <View style={{ alignItems: "center", paddingVertical: 20 }}>
                  <Ionicons name="layers-outline" size={40} color={c.subtext} />
                  <Text style={[S.emptyText, { color: c.subtext }]}>
                    No topic data yet.
                  </Text>
                </View>
              ) : (
                sortedTopics.map(([topic, score]) => (
                  <TopicRow
                    key={topic}
                    topic={topic}
                    score={score as number}
                    subtopics={Object.fromEntries(
                      Object.entries(
                        analysis.subtopicsPerformance as Record<string, number>
                      ).filter(([sub]) => sub.startsWith(topic.slice(0, 4)))
                    )}
                    themeColors={c}
                  />
                ))
              )}
            </View>
          </View>
        );

      // ── 4. Trap & Error Insights ──────────────────────────────────────────
      case 3:
        return (
          <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <SectionHeader
              iconLib="MaterialCommunityIcons"
              iconName="target"
              title="Trap & Error Insights"
            />
            <View
              style={[
                S.trapSummaryBox,
                { backgroundColor: totalTraps > 0 ? "#FEF3C7" : "#D1FAE5" },
              ]}
            >
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: "900",
                  color: totalTraps > 0 ? "#D97706" : "#059669",
                }}
              >
                {totalTraps}
              </Text>
              <Text style={{ fontSize: 12, color: "#64748B", fontWeight: "600" }}>
                Total Near-miss Traps Triggered
              </Text>
            </View>
            {Object.keys(trapCounts).length > 0 ? (
              <>
                <Text style={[S.subHeading, { color: c.text }]}>By Subject</Text>
                {Object.entries(trapCounts).map(([subject, count]) => (
                  <View key={subject} style={[S.trapRow, { borderColor: c.border }]}>
                    <View style={S.trapRowLeft}>
                      <Ionicons name="warning" size={14} color="#EF4444" />
                      <Text style={[S.trapRowSubject, { color: c.text }]}>{subject}</Text>
                    </View>
                    <View style={[S.trapCountBadge, { backgroundColor: "#FEE2E2" }]}>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: "#991B1B" }}>
                        {count}
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            ) : (
              <View style={{ alignItems: "center", paddingVertical: 20 }}>
                <Ionicons name="shield-checkmark" size={40} color="#059669" />
                <Text style={[S.emptyText, { color: c.subtext }]}>No traps detected yet.</Text>
              </View>
            )}
            <View style={[S.infoBox, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
              <Ionicons name="information-circle" size={16} color="#1D4ED8" />
              <Text style={[S.infoText, { color: "#1E40AF" }]}>
                Near-miss traps = questions where you chose an option one position away from
                the correct answer (e.g. B instead of A or C). These indicate rushed guessing
                or conceptual confusion.
              </Text>
            </View>
          </View>
        );

      // ── 5. Time & Speed Analytics ─────────────────────────────────────────
      case 4:
        return (
          <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <SectionHeader
              iconLib="Ionicons"
              iconName="time-outline"
              title="Time & Speed Analytics"
            />
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
              {[
                {
                  label: "Avg Session",
                  value: `${Math.floor(avgTime / 60)}m ${avgTime % 60}s`,
                  color: c.primary,
                },
                { label: "Avg/Question", value: `${avgTimePerQ}s`, color: "#7C3AED" },
                { label: "Sessions", value: String(allExams.length), color: "#F59E0B" },
              ].map((t) => (
                <View
                  key={t.label}
                  style={[S.timeBox, { backgroundColor: c.surface, borderColor: c.border }]}
                >
                  <Text style={[S.timeVal, { color: t.color }]}>{t.value}</Text>
                  <Text style={[S.timeLabel, { color: c.subtext }]}>{t.label}</Text>
                </View>
              ))}
            </View>

            <Text style={[S.subHeading, { color: c.text }]}>Speed Assessment</Text>
            {[
              {
                label: "Time Management",
                value:
                  avgTimePerQ < 45
                    ? "Excellent"
                    : avgTimePerQ < 90
                    ? "Good"
                    : "Needs Improvement",
                color:
                  avgTimePerQ < 45
                    ? "#059669"
                    : avgTimePerQ < 90
                    ? "#F59E0B"
                    : "#EF4444",
                icon:
                  avgTimePerQ < 45
                    ? "checkmark-circle"
                    : avgTimePerQ < 90
                    ? "warning"
                    : "close-circle",
              },
              {
                label: "JAMB pace (<1.5min/Q)",
                value: avgTimePerQ <= 90 ? "On Track" : "Too Slow",
                color: avgTimePerQ <= 90 ? "#059669" : "#EF4444",
                icon: avgTimePerQ <= 90 ? "checkmark-circle" : "close-circle",
              },
            ].map((item) => (
              <View
                key={item.label}
                style={[S.assessRow, { borderColor: c.border, backgroundColor: c.surface }]}
              >
                <View style={xtra.assessLeft}>
                  <Ionicons name={item.icon as any} size={16} color={item.color} />
                  <Text style={[xtra.assessLabel, { color: c.text }]}>{item.label}</Text>
                </View>
                <Text style={[xtra.assessValue, { color: item.color }]}>{item.value}</Text>
              </View>
            ))}
          </View>
        );

      // ── 6. Progress Over Time ─────────────────────────────────────────────
      case 5:
        return (
          <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <SectionHeader
              iconLib="Ionicons"
              iconName="trending-up-outline"
              title="Progress Over Time"
            />
            {analysis.weeklyProgress.length > 1 ? (
              <>
                <TrendChart data={analysis.weeklyProgress} color={c.primary} />
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: 12,
                  }}
                >
                  <Text style={{ fontSize: 11, color: c.subtext }}>Session 1</Text>
                  <Text style={{ fontSize: 11, color: c.subtext }}>Latest</Text>
                </View>
                <View
                  style={[
                    S.trendSummary,
                    { backgroundColor: c.surface, borderColor: c.border },
                  ]}
                >
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                  >
                    <Ionicons name={trendIcon as any} size={18} color={trendColor} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: trendColor }}>
                      {analysis.trend}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, color: c.subtext }}>
                    {analysis.trend === "Improving"
                      ? "Your recent scores are higher than your earlier average. Keep it up!"
                      : analysis.trend === "Declining"
                      ? "Your recent scores have dipped. Review weak topics and increase practice frequency."
                      : "Your performance is consistent. Push harder to shift the trend upward."}
                  </Text>
                </View>
                <Text style={[S.subHeading, { color: c.text }]}>Score History</Text>
                {analysis.weeklyProgress
                  .slice(-8)
                  .reverse()
                  .map((w: any, i: number) => (
                    <View
                      key={i}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        marginBottom: 6,
                      }}
                    >
                      <Text style={{ fontSize: 12, color: c.subtext }}>
                        Session {w.week}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color:
                            w.score >= 70
                              ? "#059669"
                              : w.score >= 50
                              ? "#F59E0B"
                              : "#EF4444",
                        }}
                      >
                        {w.score}%
                      </Text>
                    </View>
                  ))}
              </>
            ) : (
              <View style={{ alignItems: "center", paddingVertical: 20 }}>
                <Ionicons name="bar-chart-outline" size={40} color={c.subtext} />
                <Text style={[S.emptyText, { color: c.subtext }]}>
                  Complete at least 2 exams to see your trend.
                </Text>
              </View>
            )}
          </View>
        );

      // ── 7. Recommended Actions / Study Plan ──────────────────────────────
      case 6:
        return (
          <View>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <SectionHeader
                iconLib="Ionicons"
                iconName="flash-outline"
                title="Recommended Study Plan"
              />
              {studyPlan.length === 0 ? (
                <View style={{ alignItems: "center", paddingVertical: 20 }}>
                  <Ionicons name="checkmark-done-circle" size={40} color="#059669" />
                  <Text style={[S.emptyText, { color: c.subtext }]}>
                    Great job! No weak areas detected.
                  </Text>
                </View>
              ) : (
                studyPlan.map((item, i) => {
                  const badgeColor =
                    item.priority === "HIGH"
                      ? "#FEE2E2"
                      : item.priority === "MED"
                      ? "#FEF3C7"
                      : "#D1FAE5";
                  const textColor =
                    item.priority === "HIGH"
                      ? "#991B1B"
                      : item.priority === "MED"
                      ? "#92400E"
                      : "#065F46";
                  return (
                    <View
                      key={i}
                      style={[
                        S.studyCard,
                        { borderColor: c.border, backgroundColor: c.surface },
                      ]}
                    >
                      <View style={S.studyCardHeader}>
                        <Text
                          style={[S.studyCardTopic, { color: c.text }]}
                          numberOfLines={1}
                        >
                          {item.topic}
                        </Text>
                        <View
                          style={[S.priorityBadge, { backgroundColor: badgeColor }]}
                        >
                          <Text
                            style={{ fontSize: 9, fontWeight: "800", color: textColor }}
                          >
                            {item.priority}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          marginBottom: 8,
                        }}
                      >
                        <Text style={{ fontSize: 11, color: c.subtext }}>
                          Current score
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: item.score >= 60 ? "#059669" : "#EF4444",
                          }}
                        >
                          {item.score}%
                        </Text>
                      </View>
                      <View
                        style={{
                          height: 6,
                          backgroundColor: c.border,
                          borderRadius: 3,
                          overflow: "hidden",
                          marginBottom: 10,
                        }}
                      >
                        <View
                          style={{
                            width: `${item.score}%`,
                            height: "100%",
                            borderRadius: 3,
                            backgroundColor: item.score >= 60 ? "#059669" : "#EF4444",
                          }}
                        />
                      </View>
                      <View
                        style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                      >
                        <Ionicons
                          name={item.icon as any}
                          size={14}
                          color={item.iconColor}
                        />
                        <Text
                          style={{ fontSize: 12, color: c.subtext, lineHeight: 18, flex: 1 }}
                        >
                          {item.text}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {/* Focus Today */}
            {analysis.focusToday.length > 0 && (
              <View
                style={[S.card, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  <Ionicons name="today" size={16} color="#1D4ED8" />
                  <Text style={{ fontSize: 14, fontWeight: "800", color: "#1E40AF" }}>
                    Focus Today
                  </Text>
                </View>
                {analysis.focusToday.slice(0, 4).map((sub: string, i: number) => (
                  <View
                    key={i}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: "#1D4ED8",
                      }}
                    />
                    <Text style={{ fontSize: 13, color: "#1E40AF", fontWeight: "600" }}>
                      {sub}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={[S.btn, { backgroundColor: c.primary }]}
              onPress={() =>
                router.push({
                  pathname: "/intervention" as any,
                  params: { studentId },
                })
              }
            >
              <FontAwesome5 name="play" size={14} color="#fff" />
              <Text style={[S.btnText, { marginLeft: 8 }]}>Start Improvement Session</Text>
            </TouchableOpacity>
          </View>
        );

      // ── 8. Conceptual Reinforcement ───────────────────────────────────────
      case 7:
        return (
          <View>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <SectionHeader
                iconLib="Ionicons"
                iconName="bulb-outline"
                title="Conceptual Reinforcement"
              />
              <Text style={[S.sectionNote, { color: c.subtext }]}>
                These are the concepts you need to master before your exam.
              </Text>
              {concepts.length === 0 ? (
                <View style={{ alignItems: "center", paddingVertical: 20 }}>
                  <Ionicons name="checkmark-done-circle" size={40} color="#059669" />
                  <Text style={[S.emptyText, { color: c.subtext }]}>
                    All concepts are strong!
                  </Text>
                </View>
              ) : (
                concepts.map((item, i) => (
                  <View
                    key={i}
                    style={[
                      S.conceptCard,
                      { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
                    ]}
                  >
                    <View style={S.conceptHeader}>
                      <Text style={[S.conceptTopic, { color: "#1E40AF" }]}>
                        {item.topic}
                      </Text>
                      <Text
                        style={{ fontSize: 12, fontWeight: "800", color: "#EF4444" }}
                      >
                        {item.score}%
                      </Text>
                    </View>
                    <Text style={[S.conceptTip, { color: "#1E40AF" }]}>{item.tip}</Text>
                  </View>
                ))
              )}
            </View>

            {/* Strong topics */}
            {strongTopics.length > 0 && (
              <View
                style={[S.card, { backgroundColor: "#F0FDF4", borderColor: "#86EFAC" }]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  <Ionicons name="trophy" size={16} color="#059669" />
                  <Text style={{ fontSize: 14, fontWeight: "800", color: "#065F46" }}>
                    Your Strengths
                  </Text>
                </View>
                {strongTopics.map(([topic, score]) => (
                  <View
                    key={topic}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={14} color="#059669" />
                    <Text style={{ fontSize: 13, color: "#065F46", flex: 1 }}>{topic}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#059669" }}>
                      {score as number}%
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={[S.safeArea, { backgroundColor: c.surface }]}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface} />

      {/* Top Bar */}
      <TopBar
        title={`${studentName}'s Performance`}
        onBack={() => router.back()}
        c={c}
        badge={{ icon: trendIcon, color: trendColor, label: analysis.trend }}
      />

      {/* Tab Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[S.tabBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}
        contentContainerStyle={S.tabBarContent}
      >
        {TABS.map((tab, i) => (
          <TouchableOpacity
            key={tab.label}
            style={[
              S.tab,
              activeTab === i && {
                borderBottomColor: c.primary,
                borderBottomWidth: 2,
              },
            ]}
            onPress={() => setActiveTab(i)}
          >
            <TabIcon
              iconLib={tab.iconLib}
              iconName={tab.iconName}
              size={15}
              color={activeTab === i ? c.primary : c.subtext}
            />
            <Text style={[S.tabText, { color: activeTab === i ? c.primary : c.subtext }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Content */}
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={S.scroll}
        showsVerticalScrollIndicator={false}
      >
        {renderTab()}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Reusable Top Bar ─────────────────────────────────────────────────────────
function TopBar({
  title,
  onBack,
  c,
  badge,
}: {
  title: string;
  onBack: () => void;
  c: any;
  badge: { icon: string; color: string; label: string } | null;
}) {
  return (
    <View style={[S.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
      <TouchableOpacity onPress={onBack} style={S.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Ionicons name="arrow-back" size={22} color={c.primary} />
      </TouchableOpacity>
      <Text style={[S.taskTitle, { color: c.text }]} numberOfLines={1} ellipsizeMode="tail">
        {title}
      </Text>
      {badge ? (
        <View style={[S.trendBadge, { backgroundColor: badge.color + "20" }]}>
          <Ionicons name={badge.icon as any} size={12} color={badge.color} />
          <Text style={[S.trendBadgeText, { color: badge.color }]}>{badge.label}</Text>
        </View>
      ) : (
        <View style={{ width: 60 }} />
      )}
    </View>
  );
}

// ─── Extra styles (from Time tab) ─────────────────────────────────────────────
const xtra = StyleSheet.create({
  assessLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  assessLabel: { fontSize: 13, fontWeight: "600" },
  assessValue: { fontSize: 13, fontWeight: "800" },
});

const S = StyleSheet.create({
  safeArea: { flex: 1 },
  root: { flex: 1 },

  // ── Top bar ──
  taskBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) + 8 : 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  taskTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  trendBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  trendBadgeText: { fontSize: 10, fontWeight: "800" },

  // ── Tab bar ──
  tabBar: { borderBottomWidth: 1, maxHeight: 52 },
  tabBarContent: { paddingHorizontal: 6, alignItems: "center" },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginRight: 2,
  },
  tabText: { fontSize: 11, fontWeight: "700" },

  // ── Content ──
  scroll: { padding: 14, paddingBottom: 50 },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    padding: 30,
  },
  emptyText: { fontSize: 14, textAlign: "center", lineHeight: 22 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 15,
    borderRadius: 14,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  statusBanner: { borderRadius: 10, padding: 12, marginTop: 14 },
  statusBannerText: { fontSize: 12, fontWeight: "600", lineHeight: 18 },
  miniStatCard: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 3,
  },
  miniStatVal: { fontSize: 20, fontWeight: "900" },
  miniStatLabel: { fontSize: 9, fontWeight: "600", textTransform: "uppercase" },
  sectionNote: { fontSize: 11, marginBottom: 12, lineHeight: 16 },
  subHeading: { fontSize: 13, fontWeight: "800", marginBottom: 10, marginTop: 6 },
  trapSummaryBox: {
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginBottom: 14,
    gap: 4,
  },
  trapRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  trapRowLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  trapRowSubject: { fontSize: 13, fontWeight: "600" },
  trapCountBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  infoText: { fontSize: 12, lineHeight: 18, flex: 1 },
  timeBox: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 3,
  },
  timeVal: { fontSize: 15, fontWeight: "800", fontFamily: "monospace" },
  timeLabel: { fontSize: 9, fontWeight: "600", textTransform: "uppercase" },
  assessRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  trendSummary: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    marginVertical: 12,
    gap: 8,
  },
  studyCard: { borderRadius: 14, padding: 14, borderWidth: 1, marginBottom: 10 },
  studyCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  studyCardTopic: { fontSize: 14, fontWeight: "700", flex: 1 },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  conceptCard: { borderRadius: 14, padding: 14, borderWidth: 1, marginBottom: 10 },
  conceptHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  conceptTopic: { fontSize: 14, fontWeight: "800" },
  conceptTip: { fontSize: 12, lineHeight: 18 },
});
