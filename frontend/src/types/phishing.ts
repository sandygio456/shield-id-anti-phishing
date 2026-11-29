export type RiskCategory = 'aman' | 'waspada' | 'berbahaya';
export type TestPhase = 'pre_test' | 'post_test';
export type MessageChannel = 'whatsapp' | 'sms' | 'email';
export type ReportStatus = 'pending' | 'verified_phishing' | 'rejected_safe';
export type StaffRole = 'admin' | 'validator';

export interface StaffSession {
  token: string;
  user: {
    id: number;
    fullName: string;
    email: string;
    role: StaffRole;
  };
}

export interface ScanResult {
  extracted_urls: string[];
  heuristic_score: number;
  nlp_score: number;
  final_score: number;
  risk_level: RiskCategory;
  predicted_scam_type: string;
  explanation_flags: string[];
  highlighted_keywords: string[];
}

export interface ScanLogEntry {
  id: string;
  inputSource: string;
  inputText: string;
  heuristicScore: number;
  nlpScore: number;
  finalScore: number;
  riskLevel: RiskCategory;
  predictedScamType: string;
  createdAt: string;
}

export interface ModelMetricBlock {
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
}

export interface ModelEvaluationReport {
  dataset_summary: {
    total_samples: number;
    phishing_samples: number;
    normal_samples: number;
    train_size: number;
    test_size: number;
    split_ratio: string;
  };
  models: {
    keyword_baseline: ModelMetricBlock;
    nlp_only: ModelMetricBlock;
    hybrid_engine: ModelMetricBlock;
  };
}

export interface SimulationScenario {
  id: number;
  channel: MessageChannel;
  sender_display: string;
  sender_identifier: string;
  timestamp: string;
  message_body: string;
  embedded_url?: string;
  is_phishing: boolean;
  scam_category: string;
  red_flags: string[];
}

export interface AnswerRecord {
  scenario_id: number;
  user_guessed_phishing: boolean;
  is_correct: boolean;
  response_time_ms: number;
}

export interface AssessmentSummary {
  id: string;
  respondentCode: string;
  respondentName: string;
  partnerGroup: string;
  phase: TestPhase;
  scorePercentage: number;
  correctCount: number;
  totalQuestions: number;
  avgResponseSec: number;
  completedAt: string;
}

export interface PhishingReport {
  id: string;
  reporterName: string;
  partnerGroup: string;
  rawContent: string;
  suspectedCategory: string;
  status: ReportStatus;
  validatorNotes: string;
  validatedBy?: string;
  promotedToCorpus?: boolean;
  createdAt: string;
}

export interface SusSubmission {
  id: string;
  respondentCode: string;
  respondentName: string;
  partnerGroup: string;
  answers: number[];
  susScore: number;
  gradeLabel: string;
  submittedAt: string;
}

export interface PairedNGainRecord {
  respondentCode: string;
  respondentName: string;
  partnerGroup: string;
  preScore: number;
  postScore: number;
  gainDelta: number;
  nGain: number;
  nGainCategory: 'Tinggi' | 'Sedang' | 'Rendah';
  preResponseSec: number;
  postResponseSec: number;
  timeDeltaSec: number;
  susScore: number | null;
}

export interface StatisticalTestResult {
  nPairs: number;
  meanDiff: number;
  sdDiff: number;
  tStatistic: number;
  df: number;
  tPValue: number;
  wilcoxonWPlus: number;
  wilcoxonZ: number;
  wilcoxonPValue: number;
  isSignificant: boolean;
  interpretation: string;
}

export interface SusReliabilityResult {
  nRespondents: number;
  cronbachAlpha: number;
  reliabilityLabel: string;
  itemMeans: { itemLabel: string; rawMean: number; adjustedScore: number }[];
}
