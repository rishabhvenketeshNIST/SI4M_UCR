// The use-case collection form as data.
//
// Based on the ASTM F50 / NIST "AI for Manufacturing — Use Case Submission"
// questionnaire, expressed as a definition so the renderer, validation,
// filters, charts, search index and SDO evidence views are all driven from
// one place. Source question numbers are kept in comments (Q-n) for
// traceability to the questionnaire in docs/.
//
// Answers are stored as one JSON document per use case keyed by question
// id (UseCase.answers), with every categorical answer mirrored into the
// UseCaseFacet table for indexed filtering — see src/lib/useCaseData.ts.
//
// Keep this file free of Prisma/Next imports: it is used by client
// components as well as the server.

export type Option = { key: string; label: string; description?: string };

export type QuestionType =
  | "short-text"
  | "long-text"
  | "single" // one option (radio)
  | "multi" // several options (checkboxes), optional free-text "Other"
  | "yes-no"
  | "benefit-matrix" // Q35–Q42: tick a benefit, optionally give a percent
  | "roadmap-grid"; // Q111–Q120: area × timeframe, optional note per area

export type ShowWhen = { field: string; anyOf: string[] };

export type QuestionFlags = {
  filter?: boolean; // offered as a Browse / SDO filter
  highlight?: boolean; // badge near the title on the detail page
  search?: boolean; // part of the semantic-search embedding text
};

export type Question = {
  id: string;
  label: string;
  hint?: string;
  type: QuestionType;
  options?: Option[];
  allowOther?: boolean;
  /** Required to submit (when visible). Drafts never enforce this. */
  required?: boolean;
  showWhen?: ShowWhen;
  maxLength?: number;
  placeholder?: string;
  flags?: QuestionFlags;
  /** benefit-matrix rows */
  benefits?: Option[];
  /** roadmap-grid rows and columns */
  rows?: Option[];
  columns?: Option[];
};

export type Section = {
  id: string;
  title: string;
  hint?: string;
  /** Collapsed behind an "add" toggle; nothing in it is required unless requireIfStarted. */
  optional?: boolean;
  /** For optional sections: once any answer is given, its required questions apply. */
  requireIfStarted?: boolean;
  showWhen?: ShowWhen;
  questions: Question[];
};

export const FORM_VERSION = 7;

const o = (key: string, label: string, description?: string): Option => (description ? { key, label, description } : { key, label });

// ---------------------------------------------------------------------
// Shared option lists
// ---------------------------------------------------------------------

export const ISA95_LEVELS: Option[] = [
  o("l0", "Level 0 – Physical process / equipment"),
  o("l1", "Level 1 – Sensing / manipulation", "sensors, actuators, field devices"),
  o("l2", "Level 2 – Control / automation", "PLC, SCADA, DCS, co-pilot at the machine"),
  o("l3", "Level 3 – Manufacturing operations (MES)", "scheduling, line optimization, cross-asset"),
  o("l4", "Level 4 – Business planning (ERP)", "planning, engineering cross-site, governance"),
  o("l5", "Level 5 – Connected enterprise / ecosystem", "extended, cross-organization"),
];

const GAP_CATEGORIES: Option[] = [
  o("terminology", "Terminology and definitions"),
  o("testMethods", "Test methods and evaluation protocols"),
  o("metricsKpis", "Performance metrics and KPIs"),
  o("dataFormats", "Data formats and interoperability"),
  o("conformity", "Conformity assessment and certification"),
  o("competency", "Personnel competency and training"),
  o("safetyRisk", "Safety and risk management"),
  o("documentation", "Documentation, traceability, and record retention"),
  o("cybersecurity", "Cybersecurity"),
  o("workforce", "Workforce / skills guidance"),
];

const TIMEFRAMES: Option[] = [
  o("near", "Near-term (0–2 yr) — high"),
  o("mid", "Mid-term (2–5 yr) — medium"),
  o("long", "Long-term (5+ yr) — low"),
];

// ---------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------

export const FORM: Section[] = [
  {
    id: "submitter",
    title: "Submitter & organization",
    hint: "Your name, email and organization come from your account; choose how they're used.",
    questions: [
      {
        id: "organizationType", // Q1
        label: "Organization type",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("technologyProvider", "Technology Provider"),
          o("systemIntegrator", "System Integrator"),
          o("manufacturer", "Manufacturer"),
          o("researchAcademia", "Research / Academia"),
          o("government", "Government"),
          o("tradeAssociationSdo", "Trade Association / SDO"),
          o("publicPrivatePartnership", "Public-Private Partnership"),
        ], flags: { filter: true },
      },
      {
        id: "organizationSize", // Q2
        label: "Size of manufacturer",
        type: "single",
        required: true,
        options: [o("under20", "< 20 employees"), o("20to100", "20–100"), o("100to500", "100–500"), o("500plus", "500+"), o("na", "N/A")], flags: { filter: true },
      },
      {
        id: "contactConsent", // Q3
        label: "May we contact you for clarification?",
        type: "yes-no",
        required: true,
      },
      {
        id: "submitterRole", // Q6
        label: "Role or title",
        type: "short-text",
        maxLength: 200,
      },
      {
        id: "publishName", // Q8
        label: "Show your name and organization on the published use case?",
        hint: "If no, the use case is published without attribution.",
        type: "yes-no",
        required: true,
      },
    ],
  },
  {
    id: "identification",
    title: "Identification",
    questions: [
      {
        id: "title", // Q9
        label: "Use case title",
        hint: "A concise name — e.g. “Vision-based weld defect detection on automotive assembly line.”",
        type: "short-text",
        required: true,
        maxLength: 200, flags: { search: true },
      },
      {
        id: "summary", // Q10
        label: "One-line summary",
        hint: "One sentence a peer could scan — problem + AI + result.",
        type: "short-text",
        required: true,
        maxLength: 300, flags: { search: true },
      },
      {
        id: "maturity", // Q11 (minus "Failed" — see outcomeClassification)
        label: "Maturity / deployment status",
        type: "single",
        required: true,
        options: [
          o("conceptRd", "Concept / R&D"),
          o("pilotPoc", "Pilot / PoC"),
          o("scaling", "Scaling"),
          o("fullyScaled", "Fully scaled / production"),
          o("pausedDiscontinued", "Paused / discontinued"),
        ], flags: { filter: true, highlight: true },
      },
      {
        id: "outcomeClassification", // Q12
        label: "Outcome classification",
        hint: "For the success-and-failure learning library — candid answers help others most.",
        type: "single",
        required: true,
        options: [
          o("success", "Success"),
          o("partialSuccess", "Partial success"),
          o("inconclusive", "Inconclusive"),
          o("unsuccessful", "Unsuccessful / failed"),
          o("tooEarly", "Too early to tell"),
        ], flags: { filter: true, highlight: true },
      },
      {
        id: "regulatedProcess", // Q13
        label: "Regulated process?",
        type: "yes-no",
        required: true, flags: { filter: true },
      },
      {
        id: "regulatoryFramework", // Q14
        label: "Regulatory framework",
        hint: "e.g. FDA, USDA FSIS, FAA, EPA, OSHA, EU MDR, ITAR.",
        type: "short-text",
        required: true,
        showWhen: { field: "regulatedProcess", anyOf: ["yes"] },
        maxLength: 300,
      },
    ],
  },
  {
    id: "context",
    title: "Manufacturing context",
    questions: [
      {
        id: "processType", // Q15
        label: "Process type",
        type: "single",
        required: true,
        options: [o("discrete", "Discrete"), o("continuous", "Continuous"), o("batch", "Batch"), o("additive", "Additive"), o("hybrid", "Hybrid")], flags: { filter: true },
      },
      {
        id: "businessSector", // Q16
        label: "Business sector",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("aerospace", "Aerospace"),
          o("defense", "Defense"),
          o("automotive", "Automotive"),
          o("semiconductor", "Semiconductor"),
          o("medicalDevices", "Medical Devices"),
          o("foodBeverage", "Food & Beverage"),
          o("biomanufacturing", "Biomanufacturing"),
          o("consumerGoods", "Consumer Goods"),
          o("machineryEquipment", "Machinery / Equipment"),
          o("chemicalsMaterials", "Chemicals / Materials"),
          o("engineeringServices", "Engineering services"),
        ], flags: { filter: true },
      },
      {
        id: "subDomain", // Q17
        label: "Manufacturing function / sub-domain",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("designEngineering", "Design / Engineering"),
          o("processPlanning", "Process Planning"),
          o("productionOperations", "Production / Operations"),
          o("qualityControl", "Quality Control"),
          o("maintenanceAssetMgmt", "Maintenance / Asset Mgmt"),
          o("supplyChainLogistics", "Supply Chain / Logistics"),
          o("ehs", "EHS"),
          o("complianceCertificationAudit", "Compliance / Certification / Audit"),
          o("circularEconomy", "Circular Economy"),
        ], flags: { filter: true },
      },
      {
        id: "isa95Level", // Q18 + Q61 + Q94 merged
        label: "ISA-95 level where the AI acts",
        hint: "Where in the ISA-95 / IEC 62264 function architecture does the AI operate? Select every level it spans.",
        type: "multi",
        required: true,
        options: ISA95_LEVELS, flags: { filter: true },
      },
      {
        id: "manufacturingTask", // Q19
        label: "Manufacturing task",
        hint: "The specific task or process — e.g. “Predictive maintenance on CNC spindle motors.”",
        type: "long-text",
        required: true,
        maxLength: 1000, flags: { search: true },
      },
      {
        id: "priorApproach", // Q20
        label: "How was it done before AI?",
        type: "single",
        required: true,
        allowOther: true,
        options: [o("manual", "Manual"), o("ruleBased", "Rule-based / conventional automation"), o("notDone", "Not done at all")], flags: { filter: true },
      },
      {
        id: "priorEffort", // Q21
        label: "Typical effort before AI",
        type: "single",
        required: true,
        options: [
          o("withinPersonHour", "Within a person-hour"),
          o("fewPersonHours", "A few person-hours"),
          o("fewPersonDays", "A few person-days"),
          o("longer", "Longer"),
          o("na", "N/A"),
        ], flags: { filter: true },
      },
      {
        id: "analyticalGoal", // Q22
        label: "Analytical goal",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("descriptive", "Descriptive (what happened?)"),
          o("diagnostic", "Diagnostic (why?)"),
          o("predictive", "Predictive (what will happen?)"),
          o("prescriptive", "Prescriptive (what to do?)"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "aiProfile",
    title: "AI profile",
    hint: "Picking a technology type reveals its model-type question. Agentic and Physical AI add their own sections further down.",
    questions: [
      {
        id: "aiTechnologyType", // Q23
        label: "AI technology type",
        type: "multi",
        required: true,
        options: [
          o("taskSpecificMl", "Task-specific ML", "incl. Reinforcement Learning, GAN"),
          o("foundationModel", "Pre-trained Foundation Model", "LLM, VLM"),
          o("agenticAi", "Agentic / Multi-Agent AI", "also opens the Agentic AI section"),
          o("physicalAi", "Physical / Embodied AI", "also opens the Physical AI section"),
          o("knowledgePhysicsModel", "Knowledge / Causal / Physics-based model"),
        ], flags: { filter: true, highlight: true },
      },
      {
        id: "taskSpecificMlTypes", // Q24
        label: "Model type — task-specific ML",
        type: "multi",
        required: true,
        allowOther: true,
        showWhen: { field: "aiTechnologyType", anyOf: ["taskSpecificMl"] },
        options: [
          o("regression", "Regression"),
          o("svm", "SVM"),
          o("clustering", "Clustering"),
          o("reinforcementLearning", "Reinforcement Learning"),
          o("cnn", "CNN"),
          o("gan", "GAN"),
          o("gaussianProcess", "Gaussian Process"),
        ], flags: { filter: true },
      },
      {
        id: "foundationModelTypes", // Q25
        label: "Model type — foundation model",
        type: "multi",
        required: true,
        allowOther: true,
        showWhen: { field: "aiTechnologyType", anyOf: ["foundationModel"] },
        options: [
          o("llm", "LLM"),
          o("vlm", "Vision-Language Model"),
          o("multiModal", "Multi-modal Model"),
          o("refinedIndustrialFm", "Refined Industrial Foundation Model"),
          o("cadGeneration", "CAD Generation"),
          o("plcCodeGeneration", "PLC-code Generation"),
        ], flags: { filter: true },
      },
      {
        id: "knowledgePhysicsTypes", // Q26
        label: "Model type — knowledge / physics",
        type: "multi",
        required: true,
        allowOther: true,
        showWhen: { field: "aiTechnologyType", anyOf: ["knowledgePhysicsModel"] },
        options: [o("worldModel", "World Model"), o("physicsBased", "Physics-based Model"), o("ontologyKgCausality", "Ontology / Knowledge Graph / Causality")], flags: { filter: true },
      },
      {
        id: "interactionModel", // Q27 (+ Q87 merged)
        label: "Interaction / autonomy model",
        hint: "On-the-loop: the AI already acted and a human can step in. In-the-loop: nothing executes until the human signs off.",
        type: "single",
        required: true,
        options: [
          o("fullyAutonomous", "Fully autonomous", "AI decides and acts; no human involvement during operation"),
          o("humanOnTheLoop", "Human-on-the-loop (supervisory)", "AI decides and acts; a human monitors and can intervene"),
          o("humanInTheLoop", "Human-in-the-loop (approval)", "AI proposes; a human must approve, modify or reject first"),
          o("humanAiTeaming", "Human-AI teaming", "human and AI co-generate the decision"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "narrative",
    title: "Use-case narrative",
    questions: [
      {
        id: "narrative", // Q31
        label: "Narrative description",
        hint: "3–5 sentences: who interacts with the AI, what it does, the goal, and the flow of events.",
        type: "long-text",
        required: true,
        maxLength: 4000, flags: { search: true },
      },
      {
        id: "directUsers", // Q32
        label: "Direct users (roles)",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("processAutomationEngineer", "Product / Process / Automation Engineer"),
          o("machineOperator", "Line / Machine Operator"),
          o("maintenanceTechnician", "Maintenance Engineer / Technician"),
          o("qualityInspector", "Quality Engineer / Inspector"),
          o("supervisor", "Supervisor / Shift Manager"),
          o("supplyChainPlanner", "Supply Chain & Demand Planner"),
          o("plantManager", "Plant Manager / Operations Director"),
          o("cLevel", "C-level Executive"),
          o("dataScientist", "Data Engineer / Analyst / Scientist"),
          o("itSpecialist", "IT Specialist", "incl. database, output and code validation managers"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "outcomes",
    title: "Outcomes, productivity & ROI",
    questions: [
      {
        id: "intendedOutcome", // Q33 + Q81 merged
        label: "Intended outcome and target improvement",
        hint: "What success looks like when the AI works as designed, with targets where you have them — e.g. inspection accuracy ≥ 98%; engineering effort −30%.",
        type: "long-text",
        required: true,
        maxLength: 2000, flags: { search: true },
      },
      {
        id: "actualOutcome", // Q34
        label: "Actual outcome",
        hint: "What happens in practice — results, corrections, deviations. e.g. “Detected 94% of defects; operators confirm borderline cases.”",
        type: "long-text",
        required: true,
        maxLength: 2000, flags: { search: true },
      },
      {
        id: "quantifiedBenefit", // Q35–Q42
        label: "Quantified benefit",
        hint: "Tick what applies and add the percentage where you have it — the productivity / ROI signal SMMs look for.",
        type: "benefit-matrix",
        required: true,
        benefits: [
          o("throughput", "Throughput increase"),
          o("quality", "Quality / accuracy increase"),
          o("scrap", "Scrap / defects reduction"),
          o("downtime", "Downtime reduction"),
          o("engineeringEffort", "Engineering effort reduction"),
          o("cost", "Cost reduction"),
          o("cycleTime", "Cycle time reduction"),
          o("notYetMeasured", "Not yet measured"),
        ], flags: { filter: true },
      },
      {
        id: "investment", // Q43
        label: "Rough investment",
        type: "single",
        required: true,
        options: [o("under50k", "< $50k"), o("50to250k", "$50–250k"), o("250kTo1m", "$250k–1M"), o("over1m", "> $1M"), o("na", "N/A")], flags: { filter: true },
      },
      {
        id: "paybackPeriod", // Q44
        label: "Payback / ROI period",
        type: "single",
        required: true,
        options: [o("under6mo", "< 6 months"), o("6to18mo", "6–18 months"), o("over18mo", "> 18 months"), o("notAchieved", "Not achieved"), o("unknown", "Unknown")], flags: { filter: true },
      },
      {
        id: "barriersToScale", // Q45
        label: "Barriers to scale",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("dataAvailability", "Data availability / quality / contextualization"),
          o("lackOfTrust", "Lack of trust in outputs"),
          o("legacyIntegration", "Integration with legacy systems"),
          o("organizational", "Organizational / process / skills"),
          o("costRoi", "Cost / ROI unclear"),
          o("standardsInteroperability", "Standards / interoperability gaps"),
          o("regulatory", "Regulatory / compliance"),
          o("modelReliability", "Model reliability / non-determinism"),
          o("safetyAssurance", "Safety assurance"),
          o("ioVerification", "Verification of input & output"),
          o("databaseVerification", "Database verification"),
        ], flags: { filter: true },
      },
      {
        id: "dataInteropChallenges", // Q57
        label: "Data & interoperability challenges",
        hint: "Which data-related or interoperability issues created the greatest implementation challenges?",
        type: "multi",
        allowOther: true,
        showWhen: { field: "barriersToScale", anyOf: ["dataAvailability", "standardsInteroperability", "legacyIntegration"] },
        options: [
          o("dataQuality", "Data quality"),
          o("labeling", "Data labeling / annotation"),
          o("accessOwnership", "Data access and ownership"),
          o("sharing", "Data sharing across organizations"),
          o("contextualization", "Data contextualization / metadata"),
          o("legacyEquipment", "Legacy equipment integration"),
          o("multiVendor", "Multi-vendor interoperability"),
          o("vocabulary", "Lack of common vocabulary / ontology"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "risk",
    title: "AI risk & assurance",
    questions: [
      {
        id: "safetyCritical", // Q46
        label: "Safety-critical?",
        hint: "The AI's recommendation or decision has a potential for personnel injury, fatality, or damage to or loss of equipment or property.",
        type: "yes-no",
        required: true, flags: { filter: true, highlight: true },
      },
      {
        id: "severity", // Q47
        label: "Severity level",
        type: "single",
        required: true,
        showWhen: { field: "safetyCritical", anyOf: ["yes"] },
        options: [o("moderate", "Moderate"), o("severe", "Severe"), o("catastrophic", "Catastrophic")], flags: { filter: true },
      },
      {
        id: "operatorTrainingRequired", // Q28
        label: "Operator training / qualification required?",
        hint: "Are personnel who operate, oversee, or override this AI required to hold specific training or qualification?",
        type: "yes-no",
        required: true, flags: { filter: true },
      },
      {
        id: "trainingBasis", // Q29
        label: "Basis of the training / qualification",
        hint: "Internal training, vendor certification, third-party credential, or regulated license.",
        type: "long-text",
        required: true,
        showWhen: { field: "operatorTrainingRequired", anyOf: ["yes"] },
        maxLength: 1000,
      },
      {
        id: "overrideAuthority", // Q30
        label: "Override authority",
        hint: "Who is authorized to override or reject an AI output, and is that authority documented? e.g. “Quality engineer on shift may reject any defect call; overrides are logged in the MES with reason code.”",
        type: "long-text",
        required: true,
        maxLength: 1500,
      },
      {
        id: "verificationScope", // Q48
        label: "What has been verified or validated",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("databaseVerified", "Database verified"),
          o("inputVerified", "Input to AI verified"),
          o("outputVerified", "Output verified"),
          o("wholeSystem", "Whole-system validation"),
          o("none", "None"),
        ], flags: { filter: true },
      },
      {
        id: "verificationMethod", // Q83
        label: "How performance was verified",
        type: "multi",
        options: [
          o("benchmark", "Benchmark dataset"),
          o("heldOut", "Held-out test set"),
          o("abShadow", "A/B or shadow deployment"),
          o("fieldTrial", "Field trial / acceptance test"),
          o("expertReview", "Expert review"),
          o("digitalTwinSim", "Digital-twin / simulation"),
          o("noneAdHoc", "None / ad hoc"),
        ], flags: { filter: true },
      },
      {
        id: "monitoringCadence", // Q49
        label: "Monitoring cadence",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("continuous", "Continuous automated monitoring"),
          o("periodic", "Periodic scheduled review"),
          o("adHoc", "Ad-hoc or on complaint"),
          o("notMonitored", "Not monitored"),
        ], flags: { filter: true },
      },
      {
        id: "monitoringScope", // Q84
        label: "What is monitored",
        type: "multi",
        options: [
          o("noFormal", "No formal monitoring"),
          o("accuracy", "Accuracy / performance"),
          o("dataDrift", "Data drift"),
          o("modelDrift", "Model drift"),
          o("humanReview", "Human review"),
          o("automatedValidation", "Automated validation"),
        ], flags: { filter: true },
      },
      {
        id: "failureManagement", // Q85
        label: "What happens when the AI fails?",
        type: "multi",
        options: [
          o("continuesNormally", "Process continues normally"),
          o("humanTakesOver", "Human takes over"),
          o("fallbackRules", "Fallback to rules / control logic"),
          o("degraded", "Production is degraded"),
          o("mustStop", "Production must stop"),
          o("safetyFallback", "Safety-critical fallback required"),
          o("unknown", "Unknown"),
        ], flags: { filter: true },
      },
      {
        id: "riskMitigation", // Q50
        label: "Risk mitigation strategy",
        hint: "What happens when this AI fails, degrades, or is unavailable, and what fallback keeps the operation running safely?",
        type: "long-text",
        required: true,
        maxLength: 2000,
      },
    ],
  },
  {
    id: "standards",
    title: "Standards — used & gaps",
    questions: [
      {
        id: "standardsUsed", // Q51
        label: "Standards / protocols used",
        hint: "Applied in development or deployment. Select all.",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("opcUa", "OPC UA (IEC 62541)"),
          o("mtconnect", "MTConnect (ANSI/MTC1.4)"),
          o("modbus", "Modbus"),
          o("ethernetIp", "EtherNet/IP (ODVA, CIP)"),
          o("profinet", "PROFINET"),
          o("mqtt", "MQTT (ISO/IEC 20922)"),
          o("sparkplug", "Sparkplug (Eclipse)"),
          o("dds", "DDS (OMG)"),
          o("isa95", "ISA-95 / IEC 62264"),
          o("isa88", "ISA-88 / IEC 61512 — Batch control"),
          o("packml", "PackML (ISA-TR88.00.02)"),
          o("automationml", "AutomationML (IEC 62714)"),
          o("uns", "Unified Namespace (architectural pattern)"),
          o("i3x", "i3X (CESMII)"),
          o("rest", "REST API / HTTP"),
          o("graphql", "GraphQL"),
          o("sql", "SQL / database integration"),
          o("rdfOwl", "RDF / OWL (W3C)"),
          o("aas", "Asset Administration Shell (IEC 63278)"),
          o("iso23247", "ISO 23247 — Digital twin framework"),
          o("mcp", "MCP — Model Context Protocol"),
          o("a2a", "A2A — Agent2Agent protocol"),
          o("iso42001", "ISO/IEC 42001 — AI management systems"),
          o("iso23894", "ISO/IEC 23894 — AI risk management"),
          o("nistAiRmf", "NIST AI RMF (AI 100-1)"),
          o("none", "None"),
        ], flags: { filter: true },
      },
      {
        id: "standardVersions", // Q52
        label: "Standard versions",
        hint: "Optional — versions of the standards selected above.",
        type: "short-text",
        maxLength: 300,
      },
      {
        id: "standardsShortfall", // Q53 (+ Q60 merged)
        label: "Where did existing standards fall short?",
        hint: "For the standards you used, where did they fall short for this use case?",
        type: "long-text",
        required: true,
        maxLength: 3000, flags: { search: true },
      },
      {
        id: "gapCategories", // Q54
        label: "Standards gap categories",
        hint: "Which missing or immature standards limited deployment, scale-up, or adoption?",
        type: "multi",
        required: true,
        allowOther: true,
        options: GAP_CATEGORIES, flags: { filter: true },
      },
      {
        id: "criticalGap", // Q55
        label: "Single most critical gap",
        hint: "Of the categories above, the ONE gap that most limited this use case.",
        type: "single",
        required: true,
        allowOther: true,
        options: GAP_CATEGORIES, flags: { filter: true },
      },
      {
        id: "gapDetail", // Q56 (+ Q122 merged)
        label: "What specifically is missing?",
        hint: "Describe the specific gap — and what “good enough” would look like in your context.",
        type: "long-text",
        required: true,
        maxLength: 3000, flags: { search: true },
      },
      {
        id: "futureStandardsImpact", // Q58
        label: "Future standards impact",
        hint: "If a new standard, benchmark, or best-practice guideline were available tomorrow, what measurable benefit would it provide?",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("fasterDeployment", "Faster deployment"),
          o("reducedCost", "Reduced implementation cost"),
          o("interoperability", "Improved interoperability"),
          o("trust", "Higher user trust"),
          o("regulatoryApproval", "Easier regulatory / compliance approval"),
          o("aiPerformance", "Improved AI performance"),
          o("scalability", "Greater scalability across sites"),
        ], flags: { filter: true },
      },
      {
        id: "priorityOpportunity", // Q59
        label: "Priority standards development opportunity",
        hint: "If NIST, SDOs, or industry groups could develop one new standard or guideline, which would provide the greatest benefit?",
        type: "single",
        required: true,
        allowOther: true,
        options: [
          o("benchmarks", "Common AI performance benchmarks"),
          o("dataModel", "Manufacturing data model standard"),
          o("metadataProvenance", "AI metadata / provenance standard"),
          o("ontology", "Manufacturing ontology / vocabulary standard"),
          o("interopApi", "Interoperability specification / API standard"),
          o("conformanceTesting", "Conformance testing methodology"),
          o("implementationGuide", "Implementation guide / best practices"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "gapDrafting",
    title: "Draft this gap for the roadmap",
    hint: "Optional. Turns your single most critical gap into the ANSI/AMSC roadmap format so it can feed roadmap drafting.",
    optional: true,
    questions: [
      { id: "gapTitle", label: "Gap title", hint: "e.g. “Process-specific data dictionary for AI traceability.”", type: "short-text", maxLength: 200 }, // Q121
      { id: "publishedStandards", label: "Published standards you know of", hint: "Number and name where you can, or “none identified.”", type: "long-text", maxLength: 2000 }, // Q123
      { id: "inDevelopmentStandards", label: "In-development standards you know of", type: "long-text", maxLength: 2000 }, // Q124
      { id: "recommendation", label: "Recommendation", hint: "What should be developed or completed to close the gap? e.g. “Develop a standard for …”", type: "long-text", maxLength: 2000 }, // Q125
      { id: "rdNeeded", label: "R&D needed?", type: "single", options: [o("yes", "Yes"), o("no", "No"), o("maybe", "Maybe")], flags: { filter: true } }, // Q126
      { id: "rdDetail", label: "R&D needed", hint: "Briefly specify the R&D needed (or TBD).", type: "long-text", maxLength: 2000, showWhen: { field: "rdNeeded", anyOf: ["yes", "maybe"] } }, // Q127
      { id: "gapTimeframe", label: "Priority & timeframe", type: "single", options: TIMEFRAMES, flags: { filter: true } }, // Q128
      { id: "currentAlternative", label: "Current alternative", hint: "What standard, guidance, or workaround are you using while the gap is unfilled?", type: "long-text", maxLength: 2000 }, // Q129
      { id: "addressingOrganizations", label: "Organization(s) that could address it", hint: "Any SDO, agency, consortium, or research group that could take this on.", type: "long-text", maxLength: 1000 }, // Q130
    ],
  },
  {
    id: "deployment",
    title: "Deployment & technology detail",
    hint: "Part of every submission; every field here is optional — complete the depth that fits your use case.",
    questions: [
      {
        id: "deploymentLocation", // Q62
        label: "AI deployment location",
        hint: "Where the AI runs in production.",
        type: "multi",
        options: [
          o("onDevice", "On-device / embedded"),
          o("edge", "Edge (on-premise / near machine)"),
          o("factoryServer", "Factory / local server"),
          o("fog", "Fog (local network / gateway)"),
          o("privateCloud", "Private cloud / data center"),
          o("publicCloud", "Public cloud"),
          o("hybrid", "Hybrid (edge + cloud)"),
        ], flags: { filter: true },
      },
      {
        id: "trainingLocation", // Q63
        label: "Model training location",
        type: "multi",
        options: [o("onDevice", "On-device"), o("edge", "Edge"), o("factoryServer", "Factory / local server"), o("privateCloud", "Private cloud"), o("publicCloud", "Public cloud"), o("unknown", "Unknown")], flags: { filter: true },
      },
      {
        id: "digitalInfrastructure", // Q64
        label: "Digital infrastructure present",
        hint: "The data / twin foundation your AI relies on.",
        type: "multi",
        options: [
          o("verticalData", "Vertically integrated data foundation (in-plant)"),
          o("horizontalData", "Horizontally integrated / cross-site data or twin foundation"),
          o("digitalThread", "Digital thread / fabric"),
          o("knowledgeGraph", "Knowledge graph"),
          o("none", "None / ad hoc"),
        ], flags: { filter: true },
      },
      {
        id: "rolloutScale", // Q65
        label: "Production rollout scale",
        type: "single",
        options: [o("limited", "Limited deployment"), o("site", "Scaled across a site"), o("multiSite", "Multiple sites")], flags: { filter: true },
      },
      {
        id: "availability", // Q66
        label: "Availability",
        type: "single",
        options: [o("continuous", "24/7 continuous"), o("productionHours", "Production hours only"), o("periodic", "Periodic / scheduled"), o("onDemand", "On demand")], flags: { filter: true },
      },
      {
        id: "dataSources", // Q67
        label: "Data sources",
        type: "multi",
        allowOther: true,
        options: [
          o("machineSensor", "Machine / equipment sensor data"),
          o("plc", "PLC / control-system data"),
          o("scada", "SCADA / HMI data"),
          o("vision", "Machine vision / images / video"),
          o("conditionMonitoring", "Condition-monitoring data (vibration, acoustic)"),
          o("processMeasurements", "Process measurements (temperature, pressure, flow)"),
          o("machineStatus", "Machine / production status data"),
          o("robot", "Robot / automation system data"),
          o("mes", "MES / production execution data"),
          o("erp", "ERP / business-system data"),
          o("quality", "Quality / inspection data"),
          o("maintenance", "Maintenance / work-order data"),
          o("history", "Production / process history"),
          o("operatorInput", "Operator / technician input"),
          o("engineering", "Engineering / product / process data"),
          o("energy", "Energy / utility data"),
          o("supplyChain", "Supply-chain / logistics data"),
          o("documents", "Documents / manuals / work instructions"),
          o("external", "External / third-party data"),
        ], flags: { filter: true },
      },
      {
        id: "dataCharacteristics", // Q68
        label: "Data characteristics",
        type: "multi",
        options: [
          o("realTime", "Real-time"),
          o("nearRealTime", "Near-real-time"),
          o("batch", "Batch"),
          o("historical", "Historical"),
          o("labeled", "Labeled data available"),
          o("partiallyLabeled", "Labeled data partially available"),
          o("unlabeled", "Labeled data not available"),
        ], flags: { filter: true },
      },
      { id: "dataModalityVolume", label: "Data modality & volume", hint: "e.g. time-series sensor data ~50 GB/day; 4K vision images @ 30 fps.", type: "long-text", maxLength: 1000 }, // Q69
      {
        id: "aiFunction", // Q70
        label: "AI function",
        hint: "Operational detail of the analytical goal. Predict = an outcome for a specific instance; Forecast = a quantity over a time horizon.",
        type: "multi",
        allowOther: true,
        options: [
          o("detectClassify", "Detect / classify"),
          o("monitor", "Monitor"),
          o("predict", "Predict"),
          o("diagnose", "Diagnose"),
          o("forecast", "Forecast"),
          o("recommend", "Recommend"),
          o("optimize", "Optimize"),
          o("generate", "Generate content / information"),
          o("schedulePlan", "Schedule / plan"),
          o("controlActuate", "Control / actuate"),
          o("autoExecute", "Automatically execute an action"),
          o("assistOperator", "Assist an operator"),
        ], flags: { filter: true },
      },
      {
        id: "aiOutput", // Q71
        label: "AI output",
        type: "multi",
        allowOther: true,
        options: [
          o("alert", "Alert / notification"),
          o("dashboard", "Dashboard / visualization"),
          o("prediction", "Prediction / probability"),
          o("recommendedAction", "Recommended action"),
          o("setpoint", "Setpoint"),
          o("controlCommand", "Control command"),
          o("workOrder", "Work order"),
          o("productionSchedule", "Production schedule"),
          o("generatedText", "Generated text / document"),
        ], flags: { filter: true },
      },
      {
        id: "systemInteraction", // Q72
        label: "AI system interaction",
        type: "multi",
        options: [
          o("readOnly", "Read-only / monitoring"),
          o("recommendsToHumans", "Provides recommendations to humans"),
          o("sendsCommands", "Sends commands to another system"),
          o("controlsEquipment", "Directly controls equipment"),
          o("bidirectional", "Receives and sends data / commands"),
        ], flags: { filter: true },
      },
      { id: "latencyRequirement", label: "Latency requirement", hint: "Response-time budget — e.g. “< 1 ms”, “under 1 sec per inspected part”, “not time-critical”.", type: "short-text", maxLength: 300 }, // Q82
      { id: "foundationModelUsed", label: "Foundation model used", hint: "Name, version and provider — e.g. GPT-4o, Llama 3, Gemini.", type: "short-text", maxLength: 300, showWhen: { field: "aiTechnologyType", anyOf: ["foundationModel"] } }, // Q74
      {
        id: "developmentApproach", // Q75
        label: "Development approach",
        type: "multi",
        options: [o("inHouse", "In-house"), o("vendor", "Vendor / off-the-shelf"), o("coDeveloped", "Co-developed with integrator"), o("openSource", "Open-source-based"), o("research", "Research collaboration")], flags: { filter: true },
      },
      { id: "openSourceTools", label: "Open-source tools / frameworks", hint: "e.g. LangChain, PyTorch, ROS, scikit-learn.", type: "short-text", maxLength: 500 }, // Q76
      {
        id: "digitalTwinUsed", // Q77
        label: "Digital twin used?",
        hint: "ISO 23247: a fit-for-purpose digital representation of an observable manufacturing element with synchronization between the element and its representation.",
        type: "yes-no", flags: { filter: true },
      },
      { id: "digitalTwinDescription", label: "Describe the digital twin", hint: "Objective, data used, model type, and output type.", type: "long-text", maxLength: 2000, required: true, showWhen: { field: "digitalTwinUsed", anyOf: ["yes"] } }, // Q78
      {
        id: "modelLifecycle", // Q79
        label: "Model lifecycle",
        hint: "How the model is maintained over time.",
        type: "single",
        options: [
          o("fixed", "Fixed model / rarely updated"),
          o("periodicRetrain", "Periodically retrained"),
          o("continuousRetrain", "Continuously / automatically retrained"),
          o("onlineLearning", "Online learning"),
          o("manual", "Manually updated"),
          o("vendorManaged", "Vendor managed"),
          o("unknown", "Unknown"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "agentic",
    title: "Agentic / multi-agent AI",
    hint: "Shown because you selected Agentic / Multi-Agent AI. Classification axes follow VDI/VDE 2653.",
    showWhen: { field: "aiTechnologyType", anyOf: ["agenticAi"] },
    questions: [
      {
        id: "masArchitecture", // Q89
        label: "MAS architecture style",
        type: "multi",
        required: true,
        options: [
          o("hierarchical", "Hierarchical"),
          o("heterarchical", "Heterarchical"),
          o("holonic", "Holonic"),
          o("federated", "Federated"),
          o("market", "Market / Auction-based"),
          o("blackboard", "Blackboard / Shared-memory"),
          o("pipeline", "Pipeline / Sequential"),
        ], flags: { filter: true },
      },
      { id: "agentRoles", label: "Number of agents & agent roles", hint: "e.g. 5 agents — scheduler, negotiator, monitor, tool-user, supervisor.", type: "long-text", required: true, maxLength: 1000 }, // Q90
      {
        id: "agentCapabilities", // Q91
        label: "Agent capabilities",
        type: "multi",
        required: true,
        options: [
          o("perception", "Perception"),
          o("planning", "Planning"),
          o("toolCalling", "Tool / function calling"),
          o("negotiation", "Negotiation / bidding"),
          o("memory", "Memory"),
          o("learning", "Learning / adaptation"),
          o("plcCodeGeneration", "PLC Code Generation"),
        ], flags: { filter: true },
      },
      {
        id: "coordinationProtocol", // Q92
        label: "Coordination / comms protocol",
        type: "multi",
        required: true,
        options: [o("fipaAcl", "FIPA-ACL"), o("mcp", "MCP — Model Context Protocol"), o("a2a", "A2A — Agent2Agent"), o("opcUa", "OPC UA (IEC 62541)"), o("custom", "Custom / proprietary")], flags: { filter: true },
      },
      {
        id: "orchestration", // Q93
        label: "Orchestration — who is in charge",
        type: "single",
        required: true,
        options: [o("centralOrchestrator", "Central orchestrator"), o("peerToPeer", "Peer-to-peer"), o("market", "Market / auction"), o("humanSupervisor", "Human supervisor")], flags: { filter: true },
      },
      { id: "humanOversight", label: "Human oversight & intervention points", hint: "Where can a human observe, approve, or override the agents?", type: "long-text", required: true, maxLength: 2000 }, // Q95
      { id: "agentGuardrails", label: "Agent guardrails & failure containment", hint: "How are unsafe, looping, or hallucinated actions bounded? What stops a bad decision from propagating?", type: "long-text", required: true, maxLength: 2000 }, // Q96
    ],
  },
  {
    id: "physical",
    title: "Physical / embodied AI",
    hint: "Shown because you selected Physical / Embodied AI.",
    showWhen: { field: "aiTechnologyType", anyOf: ["physicalAi"] },
    questions: [
      {
        id: "embodiment", // Q98
        label: "Embodiment / platform",
        type: "multi",
        required: true,
        allowOther: true,
        options: [o("robotArm", "Industrial robot arm"), o("amr", "Mobile robot / AMR"), o("humanoid", "Humanoid"), o("cnc", "CNC / machine tool"), o("cobot", "Cobot"), o("drone", "Drone"), o("fixedCell", "Fixed manipulation cell")], flags: { filter: true },
      },
      {
        id: "physicalTask", // Q99
        label: "Physical task",
        type: "multi",
        required: true,
        allowOther: true,
        options: [o("pickPlace", "Pick / place / assembly"), o("machining", "Machining / process"), o("inspection", "Inspection"), o("materialHandling", "Material handling / logistics"), o("welding", "Welding / joining"), o("finishing", "Finishing")], flags: { filter: true },
      },
      {
        id: "sensingModalities", // Q100
        label: "Sensing modalities",
        type: "multi",
        required: true,
        allowOther: true,
        options: [o("vision", "Vision (2D / 3D)"), o("forceTorque", "Force / torque"), o("tactile", "Tactile"), o("lidar", "LiDAR"), o("audio", "Audio"), o("proprioception", "Proprioception")], flags: { filter: true },
      },
      {
        id: "controlApproach", // Q101
        label: "Control / action approach",
        type: "multi",
        required: true,
        allowOther: true,
        options: [o("classical", "Classical control"), o("rlPolicy", "RL policy"), o("imitation", "Imitation / behavior cloning"), o("vla", "Vision-Language-Action model"), o("motionPlanning", "Motion planning")], flags: { filter: true },
      },
      {
        id: "deriskMethod", // Q102
        label: "De-risk method",
        hint: "How the physical AI is de-risked before and during deployment.",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("syntheticData", "Synthetic data generation"),
          o("virtualCommissioning", "Virtual commissioning"),
          o("vvuq", "VVUQ (verification, validation & uncertainty quantification)"),
          o("rareEventTesting", "Edge and rare event testing"),
          o("humanOverride", "Human–machine loop override"),
          o("explainability", "Explainable AI mapping"),
          o("oodFiltering", "Filtering input/output data (e.g. out-of-distribution)"),
          o("adversarialTraining", "Adversarial training"),
        ], flags: { filter: true },
      },
      {
        id: "humanProximity", // Q103
        label: "Environment & human proximity",
        type: "single",
        required: true,
        allowOther: true,
        options: [o("caged", "Caged / isolated"), o("sharedWorkspace", "Shared workspace (cobot)"), o("mobileAmongPeople", "Mobile among people")], flags: { filter: true },
      },
      {
        id: "functionalSafetyStandards", // Q104
        label: "Functional safety & standards",
        type: "multi",
        required: true,
        allowOther: true,
        options: [
          o("iso10218", "ISO 10218 / RIA R15.06 — Industrial robots"),
          o("isoTs15066", "ISO/TS 15066 — Collaborative robots"),
          o("iec61508", "IEC 61508 — Functional safety of E/E/PE systems"),
          o("iso13849", "ISO 13849 — Safety-related parts of control systems"),
          o("iso12100", "ISO 12100 — Safety of machinery"),
          o("noneYet", "None yet"),
        ], flags: { filter: true },
      },
    ],
  },
  {
    id: "lessons",
    title: "Lessons learned & transferability",
    hint: "Highly encouraged — your candid answers here are the most valuable inputs to the standards mission.",
    optional: true,
    requireIfStarted: true,
    questions: [
      { id: "keyLessons", label: "Key lessons learned", hint: "What would you tell another organization attempting this? What worked, failed, or surprised you?", type: "long-text", required: true, maxLength: 3000, flags: { search: true } }, // Q106
      { id: "failureRootCause", label: "If unsuccessful: root cause and what you would do differently", type: "long-text", maxLength: 2000, showWhen: { field: "outcomeClassification", anyOf: ["unsuccessful", "partialSuccess", "inconclusive"] } }, // Q107
      { id: "informalPractices", label: "Ad-hoc / informal internal practices", hint: "Homegrown workarounds or undocumented practices no standard covers — data-cleaning tricks, prompt patterns, acceptance heuristics, tribal knowledge.", type: "long-text", required: true, maxLength: 3000 }, // Q108
      {
        id: "trustFactor", // Q109
        label: "Trust & human acceptance",
        hint: "What factor most influenced user trust and organizational acceptance?",
        type: "single",
        required: true,
        allowOther: true,
        options: [
          o("accuracy", "Accuracy / performance"),
          o("explainability", "Explainability of outputs"),
          o("humanOversight", "Human oversight and review"),
          o("traceability", "Traceability / auditability"),
          o("safetyAssurances", "Safety assurances"),
          o("regulatoryCompliance", "Regulatory compliance"),
          o("roi", "Demonstrated ROI / business value"),
        ], flags: { filter: true },
      },
      {
        id: "transferability", // Q110
        label: "Transferability",
        type: "single",
        required: true,
        options: [o("high", "High — broadly applicable across sectors / AI types"), o("medium", "Medium — applicable with adaptation"), o("low", "Low — highly context-specific")], flags: { filter: true },
      },
    ],
  },
  {
    id: "roadmap",
    title: "Standards roadmapping & outlook",
    hint: "SDO input in the ANSI/AMSC roadmap format. Near-term = 0–2 yr (high priority) · Mid-term = 2–5 yr (medium) · Long-term = 5+ yr (low).",
    questions: [
      {
        id: "roadmapPriorities", // Q111–Q120
        label: "Standards roadmap area — when is it needed?",
        hint: "For each area, mark when a standard, guideline, or measurement method is needed for your use case, or N/A. The note per area is optional.",
        type: "roadmap-grid",
        required: true,
        rows: [
          o("fundamental", "a. Fundamental manufacturing AI standards", "e.g. reducing non-deterministic behavior of industrial foundation models"),
          o("readiness", "b. Manufacturing AI readiness", "connectivity, interoperability, metadata for traceability, data-quality measurement, contextualization"),
          o("evaluation", "c. Model evaluation & testing", "standards, practices & guidelines for manufacturing AI"),
          o("guardrails", "d. Manufacturing AI guardrail development"),
          o("humanAiTeaming", "e. Human–AI teaming for manufacturing tasks"),
          o("taskSpecific", "f. Task-specific AI algorithm development"),
          o("derisking", "g. De-risking AI with digital-twin / physics-based & causal models"),
          o("functionalSafety", "h. Functional safety for AI-enabled manufacturing"),
          o("other", "Other roadmap priority", "name it in the note"),
        ],
        columns: [o("near", "Near-term (0–2 yr)"), o("mid", "Mid-term (2–5 yr)"), o("long", "Long-term (5+ yr)"), o("na", "N/A")], flags: { filter: true },
      },
    ],
  },
];

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

export type Answers = Record<string, unknown>;
export type BenefitAnswer = { selected: string[]; percent: Record<string, number | null> };
export type RoadmapAnswer = { timeframe: Record<string, string>; notes: Record<string, string> };

export const ALL_QUESTIONS: Question[] = FORM.flatMap((s) => s.questions);
const QUESTION_INDEX = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
const SECTION_OF = new Map(FORM.flatMap((s) => s.questions.map((q) => [q.id, s] as const)));

export function getQuestion(id: string): Question | undefined {
  return QUESTION_INDEX.get(id);
}

export function sectionOf(id: string): Section | undefined {
  return SECTION_OF.get(id);
}

export function emptyAnswer(q: Question): unknown {
  switch (q.type) {
    case "multi":
      return [];
    case "benefit-matrix":
      return { selected: [], percent: {} } as BenefitAnswer;
    case "roadmap-grid":
      return { timeframe: {}, notes: {} } as RoadmapAnswer;
    default:
      return "";
  }
}

export function emptyAnswers(): Answers {
  return Object.fromEntries(ALL_QUESTIONS.map((q) => [q.id, emptyAnswer(q)]));
}

/** The values an answer contributes for show-when checks and facets. */
export function answerKeys(q: Question, value: unknown): string[] {
  if (value == null) return [];
  switch (q.type) {
    case "multi":
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
    case "single":
    case "yes-no":
      return typeof value === "string" && value ? [value] : [];
    case "benefit-matrix": {
      const v = value as Partial<BenefitAnswer>;
      return Array.isArray(v?.selected) ? v.selected.filter((x): x is string => typeof x === "string") : [];
    }
    case "roadmap-grid": {
      const v = value as Partial<RoadmapAnswer>;
      return v?.timeframe ? Object.entries(v.timeframe).filter(([, t]) => t && t !== "na").map(([row, t]) => `${row}:${t}`) : [];
    }
    default:
      return [];
  }
}

export function isEmptyAnswer(q: Question, value: unknown): boolean {
  if (value == null) return true;
  switch (q.type) {
    case "short-text":
    case "long-text":
    case "single":
    case "yes-no":
      return typeof value !== "string" || value.trim() === "";
    case "multi":
      return answerKeys(q, value).length === 0;
    case "benefit-matrix":
      return answerKeys(q, value).length === 0;
    case "roadmap-grid": {
      const v = value as Partial<RoadmapAnswer>;
      return !v?.timeframe || Object.values(v.timeframe).every((t) => !t);
    }
  }
}

function conditionMet(cond: ShowWhen | undefined, answers: Answers): boolean {
  if (!cond) return true;
  const q = getQuestion(cond.field);
  if (!q) return true;
  const keys = answerKeys(q, answers[cond.field]);
  return cond.anyOf.some((k) => keys.includes(k));
}

export function isSectionVisible(section: Section, answers: Answers): boolean {
  return conditionMet(section.showWhen, answers);
}

export function isQuestionVisible(q: Question, answers: Answers): boolean {
  const section = sectionOf(q.id);
  if (section && !isSectionVisible(section, answers)) return false;
  return conditionMet(q.showWhen, answers);
}

/** True when any question in an optional section has an answer. */
export function isSectionStarted(section: Section, answers: Answers): boolean {
  return section.questions.some((q) => !isEmptyAnswer(q, answers[q.id]));
}

export const OPTION_LABELS: Record<string, Map<string, string>> = Object.fromEntries(
  ALL_QUESTIONS.map((q) => [q.id, new Map([...(q.options ?? []), ...(q.benefits ?? []), ...(q.rows ?? []), ...(q.columns ?? [])].map((op) => [op.key, op.label]))])
);

/** Label for an option key; free-text "Other" entries come back unchanged. */
export function optionLabel(questionId: string, key: string): string {
  return OPTION_LABELS[questionId]?.get(key) ?? key;
}

/** Display string for any answer. */
export function displayAnswer(q: Question, value: unknown): string {
  if (value == null) return "";
  switch (q.type) {
    case "short-text":
    case "long-text":
      return typeof value === "string" ? value.trim() : "";
    case "single":
      return typeof value === "string" && value ? optionLabel(q.id, value) : "";
    case "yes-no":
      return value === "yes" ? "Yes" : value === "no" ? "No" : "";
    case "multi":
      return answerKeys(q, value).map((k) => optionLabel(q.id, k)).join(", ");
    case "benefit-matrix": {
      const v = value as Partial<BenefitAnswer>;
      return answerKeys(q, value)
        .map((k) => {
          const pct = v.percent?.[k];
          return typeof pct === "number" ? `${optionLabel(q.id, k)} (${pct}%)` : optionLabel(q.id, k);
        })
        .join(", ");
    }
    case "roadmap-grid": {
      const v = value as Partial<RoadmapAnswer>;
      return (q.rows ?? [])
        .map((row) => {
          const t = v.timeframe?.[row.key];
          if (!t) return null;
          const note = v.notes?.[row.key]?.trim();
          return `${row.label}: ${optionLabel(q.id, t)}${note ? ` — ${note}` : ""}`;
        })
        .filter(Boolean)
        .join("\n");
    }
  }
}

/** Questions whose categorical answers are indexed for filtering. */
export const FILTER_QUESTIONS: Question[] = ALL_QUESTIONS.filter((q) => q.flags?.filter);
export const PRIMARY_FILTER_IDS = ["subDomain", "aiTechnologyType", "businessSector", "maturity", "isa95Level"];
