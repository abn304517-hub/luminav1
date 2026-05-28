// analyticsEngine.tsx — Enhanced with predicted score, retention risk, study velocity

export interface ExamResult {
  score: number;
  date: string;
  questions?: any[];
  answers?: any;
}

export interface AnalysisResult {
  averageScore: number;
  trend: string;
  trendAcceleration: number;         // rate of score change (positive = speeding up improvement)
  weakTopics: string[];
  strongTopics: string[];
  weakSubtopics: string[];
  strongSubtopics: string[];
  subjectsPerformance: Record<string, number>;
  topicsPerformance: Record<string, number>;
  subtopicsPerformance: Record<string, number>;
  studyRecommendations: string[];
  weeklyProgress: { week: number; score: number }[];
  focusToday: string[];
  topicAccuracy: number;
  subtopicAttempts: number;
  correctRatio: number;
  topicPriority: Record<string, number>;
  difficultyMetric?: number;
  confidenceMetric?: number;

  // Adaptive engine bridge
  weakTopicWeights?: Record<string, number>;
  strongTopicWeights?: Record<string, number>;
  urgencyMap?: Record<string, number>;

  // Enhanced outputs
  predictedJambScore: number;       // predicted total out of 400
  predictedWaecGrade: string;       // A1, B2, B3, C4, C5, C6, D7, E8, F9
  retentionRisk: Record<string, number>;  // 0–1, how likely the topic is forgotten soon
  studyVelocity: number;            // rate of improvement (questions mastered per session)
  daysToReadiness: number;          // estimated days to reach 70% exam readiness
}

// ----------------------------
// HELPERS
// ----------------------------
function ema(prev: number, curr: number, alpha = 0.3) {
  return prev === 0 ? curr : alpha * curr + (1 - alpha) * prev;
}

function safeDivide(a: number, b: number): number {
  return b === 0 ? 0 : a / b;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// ----------------------------
// MAIN ANALYSIS
// ----------------------------
export function analyzePerformance(exams: ExamResult[]): AnalysisResult {
  if (!exams || exams.length === 0) {
    return {
      averageScore: 0,
      trend: "No data",
      trendAcceleration: 0,
      weakTopics: [],
      strongTopics: [],
      weakSubtopics: [],
      strongSubtopics: [],
      subjectsPerformance: {},
      topicsPerformance: {},
      subtopicsPerformance: {},
      studyRecommendations: [],
      weeklyProgress: [],
      focusToday: [],
      topicAccuracy: 0,
      subtopicAttempts: 0,
      correctRatio: 0,
      topicPriority: {},
      difficultyMetric: 0,
      confidenceMetric: 0,
      weakTopicWeights: {},
      strongTopicWeights: {},
      urgencyMap: {},
      predictedJambScore: 0,
      predictedWaecGrade: "F9",
      retentionRisk: {},
      studyVelocity: 0,
      daysToReadiness: 999,
    };
  }

  let totalScore = 0;
  let totalCorrect = 0;
  let totalAttempts = 0;

  const subjects: Record<string, { correct: number; total: number }> = {};
  const topics: Record<
    string,
    {
      correct: number;
      total: number;
      lastSeen: number;
      emaAccuracy: number;
      trend: number;
    }
  > = {};
  const subtopics: Record<
    string,
    { correct: number; total: number; emaAccuracy: number }
  > = {};

  const focusTodaySet = new Set<string>();

  let difficultySum = 0;
  let confidenceSum = 0;
  let difficultyCount = 0;
  let confidenceCount = 0;

  // ----------------------------
  // LOOP THROUGH EXAMS
  // ----------------------------
  exams.forEach((exam, examIndex) => {
    totalScore += exam.score || 0;

    if (!exam.questions || !exam.answers) return;

    exam.questions.forEach((q: any, idx: number) => {
      const correct = exam.answers[idx] === q.correctAnswer;

      // SUBJECTS
      if (!subjects[q.subject]) {
        subjects[q.subject] = { correct: 0, total: 0 };
      }
      subjects[q.subject].total++;
      if (correct) subjects[q.subject].correct++;

      // TOPICS
      if (!topics[q.topic]) {
        topics[q.topic] = {
          correct: 0,
          total: 0,
          lastSeen: examIndex,
          emaAccuracy: correct ? 1 : 0,
          trend: 0,
        };
      }
      topics[q.topic].total++;
      if (correct) topics[q.topic].correct++;

      const instantAcc = correct ? 1 : 0;
      const prevEMA = topics[q.topic].emaAccuracy;
      const newEMA = ema(prevEMA, instantAcc);
      topics[q.topic].trend = newEMA - prevEMA;
      topics[q.topic].emaAccuracy = newEMA;
      topics[q.topic].lastSeen = examIndex;

      // SUBTOPICS
      if (!subtopics[q.subtopic]) {
        subtopics[q.subtopic] = {
          correct: 0,
          total: 0,
          emaAccuracy: correct ? 1 : 0,
        };
      }
      subtopics[q.subtopic].total++;
      if (correct) subtopics[q.subtopic].correct++;
      subtopics[q.subtopic].emaAccuracy = ema(
        subtopics[q.subtopic].emaAccuracy,
        instantAcc
      );

      // TOTAL METRICS
      totalAttempts++;
      if (correct) totalCorrect++;

      if (q.difficultyMetric !== undefined) {
        difficultySum += q.difficultyMetric;
        difficultyCount++;
      }
      if (q.confidenceMetric !== undefined) {
        confidenceSum += q.confidenceMetric;
        confidenceCount++;
      }
    });
  });

  const averageScore = Math.round(safeDivide(totalScore, exams.length));

  // ── Trend & acceleration ─────────────────────────────────────────────────
  const lastN = exams.slice(-5);
  const prevN = exams.slice(-10, -5);
  const avgLast = safeDivide(lastN.reduce((a, b) => a + (b.score || 0), 0), lastN.length);
  const avgPrev = prevN.length > 0
    ? safeDivide(prevN.reduce((a, b) => a + (b.score || 0), 0), prevN.length)
    : avgLast;

  // Acceleration: how fast is the trend changing? (score per session)
  const trendAcceleration = exams.length >= 3
    ? (exams[exams.length - 1].score - exams[exams.length - 3].score) / 2
    : 0;

  let trend = "Stable";
  if (avgLast > avgPrev + 3) trend = "Improving";
  else if (avgLast < avgPrev - 3) trend = "Declining";

  // ── Subject performance ───────────────────────────────────────────────────
  const subjectsPerformance: Record<string, number> = {};
  Object.keys(subjects).forEach((sub) => {
    subjectsPerformance[sub] = Math.round(
      safeDivide(subjects[sub].correct, subjects[sub].total) * 100
    );
  });

  // ── Topics ───────────────────────────────────────────────────────────────
  const topicsPerformance: Record<string, number> = {};
  const weakTopics: string[] = [];
  const strongTopics: string[] = [];
  const topicPriority: Record<string, number> = {};
  const weakTopicWeights: Record<string, number> = {};
  const strongTopicWeights: Record<string, number> = {};
  const urgencyMap: Record<string, number> = {};
  const retentionRisk: Record<string, number> = {};

  const currentWeek = exams.length;

  Object.keys(topics).forEach((topic) => {
    const stat = topics[topic];
    const percent = safeDivide(stat.correct, stat.total) * 100;
    topicsPerformance[topic] = Math.round(percent);

    if (percent < 40) {
      weakTopics.push(topic);
      weakTopicWeights[topic] = clamp((40 - percent) / 40, 0, 1);
    } else if (percent > 80) {
      strongTopics.push(topic);
      strongTopicWeights[topic] = clamp((percent - 80) / 20, 0, 1);
    }

    const weeksSinceSeen = currentWeek - stat.lastSeen;
    let priority = 0;

    if (percent < 40) priority += 4;
    else if (percent < 60) priority += 2;

    priority += weeksSinceSeen * 0.8;   // staleness penalty (softer than before)
    if (stat.trend < -0.02) priority += 3;  // declining EMA
    if (stat.trend > 0.05) priority -= 1;   // improving EMA
    priority += (1 - stat.emaAccuracy) * 4;

    if (difficultyCount > 0 && difficultySum / difficultyCount > 0.6) priority += 1;
    if (confidenceCount > 0 && confidenceSum / confidenceCount < 1) priority += 2;

    const finalPriority = Math.round(clamp(priority, 0, 10));
    topicPriority[topic] = finalPriority;
    urgencyMap[topic] = clamp(finalPriority / 10, 0, 1);

    // Retention risk: combination of staleness + low mastery
    // A mastered topic left unseen for weeks has HIGH retention risk
    const stalenessRisk = clamp(weeksSinceSeen / 8, 0, 1);
    const masteryRisk = clamp(1 - percent / 100, 0, 1);
    retentionRisk[topic] = clamp(stalenessRisk * 0.5 + masteryRisk * 0.5, 0, 1);
  });

  // ── Subtopics ─────────────────────────────────────────────────────────────
  const subtopicsPerformance: Record<string, number> = {};
  const weakSubtopics: string[] = [];
  const strongSubtopics: string[] = [];

  Object.keys(subtopics).forEach((sub) => {
    const percent = safeDivide(subtopics[sub].correct, subtopics[sub].total) * 100;
    subtopicsPerformance[sub] = Math.round(percent);
    if (percent < 40) weakSubtopics.push(sub);
    else if (percent > 80) strongSubtopics.push(sub);
    if (subtopics[sub].emaAccuracy < 0.6) focusTodaySet.add(sub);
  });

  const focusToday = Array.from(focusTodaySet);

  // ── Study recommendations ─────────────────────────────────────────────────
  // Rank weak topics by urgency and retention risk, take top 5
  const rankedWeakTopics = weakTopics
    .map((t) => ({ topic: t, score: (urgencyMap[t] ?? 0) * 0.6 + (retentionRisk[t] ?? 0) * 0.4 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const studyRecommendations = rankedWeakTopics.map(({ topic }) =>
    `${topic}: Below 40% accuracy — do 10–15 targeted questions and review every mistake immediately.`
  );

  if (studyRecommendations.length === 0 && weakSubtopics.length > 0) {
    studyRecommendations.push(
      `Focus on: ${weakSubtopics.slice(0, 3).join(", ")} — these subtopics need attention.`
    );
  }

  // ── Weekly progress ───────────────────────────────────────────────────────
  const weeklyProgress = exams.map((e, i) => ({ week: i + 1, score: e.score || 0 }));

  // ── Core metrics ─────────────────────────────────────────────────────────
  const topicAccuracy = totalAttempts
    ? Math.round((totalCorrect / totalAttempts) * 1000) / 10 : 0;
  const subtopicAttempts = totalAttempts;
  const correctRatio = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) / 100 : 0;
  const difficultyMetric = difficultyCount ? difficultySum / difficultyCount : 0;
  const confidenceMetric = confidenceCount ? confidenceSum / confidenceCount : 0;

  // ── Predicted JAMB Score (out of 400) ────────────────────────────────────
  // JAMB = 4 subjects × 100 marks each. We estimate per-subject score from accuracy.
  // A student at X% accuracy on a subject scores approximately X marks out of 100.
  // We apply a slight calibration: JAMB questions are harder than practice average.
  const subjectScores = Object.values(subjectsPerformance);
  const jambCalibration = 0.85; // JAMB is ~15% harder than practice
  const predictedJambScore = subjectScores.length > 0
    ? Math.round(
        subjectScores.slice(0, 4).reduce((a, b) => a + b, 0) /
        Math.max(subjectScores.slice(0, 4).length, 1) *
        jambCalibration
      )
    : 0;

  // ── Predicted WAEC Grade ─────────────────────────────────────────────────
  const waecAccuracy = averageScore;
  let predictedWaecGrade = "F9";
  if (waecAccuracy >= 75) predictedWaecGrade = "A1";
  else if (waecAccuracy >= 70) predictedWaecGrade = "B2";
  else if (waecAccuracy >= 65) predictedWaecGrade = "B3";
  else if (waecAccuracy >= 60) predictedWaecGrade = "C4";
  else if (waecAccuracy >= 55) predictedWaecGrade = "C5";
  else if (waecAccuracy >= 50) predictedWaecGrade = "C6";
  else if (waecAccuracy >= 45) predictedWaecGrade = "D7";
  else if (waecAccuracy >= 40) predictedWaecGrade = "E8";

  // ── Study velocity (topics mastered per session) ──────────────────────────
  const masteredTopics = Object.values(topicsPerformance).filter((p) => p >= 80).length;
  const studyVelocity = exams.length > 0
    ? Math.round((masteredTopics / exams.length) * 100) / 100
    : 0;

  // ── Days to readiness ─────────────────────────────────────────────────────
  // Estimate how many more sessions needed to reach 70% average
  // Based on current velocity and gap to target
  const targetScore = 70;
  const gap = Math.max(0, targetScore - averageScore);
  const scorePerSession = trendAcceleration > 0 ? trendAcceleration : 0.5;
  const daysToReadiness = scorePerSession > 0 ? Math.ceil(gap / scorePerSession) : 999;

  return {
    averageScore,
    trend,
    trendAcceleration: Math.round(trendAcceleration * 10) / 10,
    weakTopics,
    strongTopics,
    weakSubtopics,
    strongSubtopics,
    subjectsPerformance,
    topicsPerformance,
    subtopicsPerformance,
    studyRecommendations,
    weeklyProgress,
    focusToday,
    topicAccuracy,
    subtopicAttempts,
    correctRatio,
    topicPriority,
    difficultyMetric,
    confidenceMetric,
    weakTopicWeights,
    strongTopicWeights,
    urgencyMap,
    predictedJambScore,
    predictedWaecGrade,
    retentionRisk,
    studyVelocity,
    daysToReadiness,
  };
}