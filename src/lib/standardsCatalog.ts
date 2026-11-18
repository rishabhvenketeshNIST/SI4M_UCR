// Standards knowledge model: the standards the form offers (plus a few that
// applicability rules can suggest), who publishes them, which committee
// owns them where that is well established, what they cover, when they are
// potentially applicable to a use case, and which overlap or complement
// each other. Extend this file to add standards; no migration needed.
//
// Provenance: organization/committee attributions are general public
// knowledge about the standards bodies and are marked `attribution:
// "public"`; nothing here is verified against the bodies' registries, and
// the UI says so. Applicability rules are heuristics over the structured
// answers — they yield "potential applicability", never "verified".

import type { Answers } from "@/lib/formDefinition";
import { answerKeys, getQuestion } from "@/lib/formDefinition";

export type StandardRecord = {
  key: string; // matches the standardsUsed / functionalSafetyStandards / coordinationProtocol option keys where one exists
  name: string;
  organization: string;
  committee?: string;
  attribution: "public";
  domain: StandardDomain;
  covers: string; // one sentence on scope
  url?: string;
  /** Potential applicability: evaluated against a use case's answers. */
  appliesWhen?: (a: Answers, has: (q: string, ...keys: string[]) => boolean) => boolean;
  appliesBecause?: string;
  /** Overlapping / complementary standards (keys). */
  overlaps?: string[];
  complements?: string[];
  /** Gap categories this standard partially addresses (for coverage assessment). */
  addresses?: string[];
};

export type StandardDomain =
  | "connectivity"
  | "integration"
  | "data-model"
  | "digital-twin"
  | "agent"
  | "ai-governance"
  | "safety"
  | "quality-regulatory"
  | "metrics"
  | "cybersecurity"
  | "web";

export const DOMAIN_LABELS: Record<StandardDomain, string> = {
  connectivity: "Device / machine connectivity",
  integration: "Enterprise–control integration",
  "data-model": "Data models & semantics",
  "digital-twin": "Digital twins",
  agent: "Agent protocols",
  "ai-governance": "AI management & risk",
  safety: "Functional / machinery safety",
  "quality-regulatory": "Quality & regulatory",
  metrics: "Metrics & KPIs",
  cybersecurity: "Cybersecurity",
  web: "General web / data APIs",
};

export const STANDARDS: StandardRecord[] = [
  { key: "opcUa", name: "OPC UA (IEC 62541)", organization: "OPC Foundation / IEC", committee: "IEC TC 65", attribution: "public", domain: "connectivity", covers: "Platform-independent information modelling and secure data exchange between industrial devices and applications.", url: "https://opcfoundation.org/about/opc-technologies/opc-ua/", appliesWhen: (_a, has) => has("isa95Level", "l1", "l2", "l3"), appliesBecause: "the AI operates at ISA-95 levels 1–3 where OPC UA is the usual machine-to-application interface", overlaps: ["mtconnect"], complements: ["mqtt", "isa95", "aas"], addresses: ["dataFormats"] },
  { key: "mtconnect", name: "MTConnect (ANSI/MTC1.4)", organization: "MTConnect Institute", attribution: "public", domain: "connectivity", covers: "Read-only semantic data model for manufacturing equipment, especially machine tools.", url: "https://www.mtconnect.org/", appliesWhen: (_a, has) => has("isa95Level", "l1", "l2") && (has("processType", "discrete") || has("dataSources", "machineSensor", "machineStatus")), appliesBecause: "discrete machine data at the edge is MTConnect's scope", overlaps: ["opcUa"], addresses: ["dataFormats", "terminology"] },
  { key: "modbus", name: "Modbus", organization: "Modbus Organization", attribution: "public", domain: "connectivity", covers: "Simple register-based fieldbus protocol.", url: "https://www.modbus.org/modbus-specifications", appliesWhen: (_a, has) => has("isa95Level", "l1", "l2"), appliesBecause: "field-level device access" },
  { key: "ethernetIp", name: "EtherNet/IP (ODVA, CIP)", organization: "ODVA", attribution: "public", domain: "connectivity", covers: "Industrial Ethernet based on the Common Industrial Protocol.", url: "https://www.odva.org/technology-standards/key-technologies/ethernet-ip/", appliesWhen: (_a, has) => has("isa95Level", "l1", "l2"), appliesBecause: "field-level device access" },
  { key: "profinet", name: "PROFINET", organization: "PROFIBUS & PROFINET International", attribution: "public", domain: "connectivity", covers: "Industrial Ethernet for automation.", url: "https://www.profibus.com/technologies/profinet", appliesWhen: (_a, has) => has("isa95Level", "l1", "l2"), appliesBecause: "field-level device access" },
  { key: "mqtt", name: "MQTT (ISO/IEC 20922)", organization: "OASIS / ISO/IEC", attribution: "public", domain: "connectivity", covers: "Lightweight publish/subscribe messaging.", url: "https://mqtt.org/", appliesWhen: (_a, has) => has("dataCharacteristics", "realTime", "nearRealTime"), appliesBecause: "streaming data from the plant", complements: ["sparkplug", "uns"] },
  { key: "sparkplug", name: "Sparkplug (Eclipse)", organization: "Eclipse Foundation", attribution: "public", domain: "connectivity", covers: "Topic namespace and payload definition for MQTT in industrial settings.", url: "https://sparkplug.eclipse.org/specification/", appliesWhen: (_a, has) => has("standardsUsed", "mqtt"), appliesBecause: "MQTT is in use without a defined payload/topic convention", complements: ["mqtt", "uns"], addresses: ["dataFormats"] },
  { key: "dds", name: "DDS (OMG)", organization: "Object Management Group", attribution: "public", domain: "connectivity", covers: "Data-centric real-time publish/subscribe middleware.", url: "https://www.omg.org/dds/", appliesWhen: (_a, has) => has("aiTechnologyType", "physicalAi") && has("dataCharacteristics", "realTime"), appliesBecause: "real-time data exchange in robotic systems (also the ROS 2 transport)" },
  { key: "isa95", name: "ISA-95 / IEC 62264", organization: "ISA / IEC", committee: "ISA95 committee; IEC TC 65/SC 65E", attribution: "public", domain: "integration", covers: "Models and terminology for enterprise–control system integration (levels 3–4).", url: "https://webstore.iec.ch/en/publication/6675", appliesWhen: (_a, has) => has("isa95Level", "l3", "l4"), appliesBecause: "the AI exchanges data between operations management and business systems", complements: ["opcUa", "aas"], addresses: ["terminology", "dataFormats"] },
  { key: "isa88", name: "ISA-88 / IEC 61512 — Batch control", organization: "ISA / IEC", committee: "ISA88 committee; IEC TC 65/SC 65E", attribution: "public", domain: "integration", covers: "Models and terminology for batch process control.", url: "https://webstore.iec.ch/en/publication/5528", appliesWhen: (_a, has) => has("processType", "batch"), appliesBecause: "batch process", addresses: ["terminology"] },
  { key: "packml", name: "PackML (ISA-TR88.00.02)", organization: "ISA / OMAC", attribution: "public", domain: "integration", covers: "Machine and unit state model for packaging machinery.", url: "https://www.isa.org/products/isa-tr88-00-02-2022-machine-and-unit-states-an-imp", appliesWhen: (_a, has) => has("businessSector", "consumerGoods", "foodBeverage") && has("subDomain", "productionOperations"), appliesBecause: "packaging-line states and OEE context", addresses: ["metricsKpis", "terminology"] },
  { key: "automationml", name: "AutomationML (IEC 62714)", organization: "AutomationML e.V. / IEC", committee: "IEC TC 65/SC 65E", attribution: "public", domain: "data-model", covers: "Exchange format for engineering data across tools.", url: "https://www.automationml.org/", appliesWhen: (_a, has) => has("subDomain", "designEngineering", "processPlanning"), appliesBecause: "engineering data exchange", complements: ["aas"], addresses: ["dataFormats"] },
  { key: "uns", name: "Unified Namespace (architectural pattern)", organization: "Community pattern (not a formal standard)", attribution: "public", domain: "integration", covers: "Event-driven, hierarchical plant data namespace, usually over MQTT.", complements: ["mqtt", "sparkplug", "isa95"] },
  { key: "i3x", name: "i3X (CESMII)", organization: "CESMII", attribution: "public", domain: "integration", covers: "Industrial information interoperability exchange specification.", url: "https://www.i3x.dev/", appliesWhen: (_a, has) => has("isa95Level", "l3", "l4", "l5"), appliesBecause: "cross-system contextualized data exchange", complements: ["opcUa", "isa95"], addresses: ["dataFormats"] },
  { key: "rest", name: "REST API / HTTP", organization: "IETF (HTTP); REST is an architectural style", attribution: "public", domain: "web", covers: "General web API integration." },
  { key: "graphql", name: "GraphQL", organization: "GraphQL Foundation", attribution: "public", domain: "web", covers: "Query language for APIs.", url: "https://graphql.org/" },
  { key: "sql", name: "SQL / database integration", organization: "ISO/IEC JTC 1/SC 32 (SQL)", attribution: "public", domain: "web", covers: "Relational database access." },
  { key: "rdfOwl", name: "RDF / OWL (W3C)", organization: "W3C", attribution: "public", domain: "data-model", covers: "Graph data model and ontology language for semantic interoperability.", url: "https://www.w3.org/OWL/", appliesWhen: (_a, has) => has("aiTechnologyType", "knowledgePhysicsModel") || has("digitalInfrastructure", "knowledgeGraph") || has("dataInteropChallenges", "vocabulary"), appliesBecause: "knowledge graphs or vocabulary problems are reported", complements: ["aas", "iso23247"], addresses: ["terminology", "dataFormats"] },
  { key: "aas", name: "Asset Administration Shell (IEC 63278)", organization: "IDTA / IEC", committee: "IEC TC 65", attribution: "public", domain: "digital-twin", covers: "Standardized digital representation of assets (digital twin metamodel and submodels).", url: "https://webstore.iec.ch/en/publication/65628", appliesWhen: (a, has) => a.digitalTwinUsed === "yes" || has("digitalInfrastructure", "digitalThread", "horizontalData"), appliesBecause: "a digital twin or digital thread is in use", complements: ["opcUa", "iso23247", "automationml"], addresses: ["dataFormats", "terminology"] },
  { key: "iso23247", name: "ISO 23247 — Digital twin framework for manufacturing", organization: "ISO", committee: "ISO/TC 184/SC 4", attribution: "public", domain: "digital-twin", covers: "Reference architecture and information exchange for manufacturing digital twins.", url: "https://www.iso.org/standard/75066.html", appliesWhen: (a, has) => a.digitalTwinUsed === "yes" || has("knowledgePhysicsTypes", "physicsBased", "worldModel") || has("deriskMethod", "virtualCommissioning"), appliesBecause: "a digital twin or physics-based model is part of the use case", complements: ["aas"], addresses: ["terminology", "testMethods"] },
  { key: "mcp", name: "MCP — Model Context Protocol", organization: "Open specification (Agentic AI Foundation, Linux Foundation)", attribution: "public", domain: "agent", covers: "Protocol for connecting language-model agents to tools and data.", url: "https://modelcontextprotocol.io/", appliesWhen: (_a, has) => has("aiTechnologyType", "agenticAi") || has("agentCapabilities", "toolCalling"), appliesBecause: "agents call tools", overlaps: ["a2a"] },
  { key: "a2a", name: "A2A — Agent2Agent protocol", organization: "Open specification (originated by Google; Linux Foundation)", attribution: "public", domain: "agent", covers: "Interoperability protocol between agents.", appliesWhen: (_a, has) => has("aiTechnologyType", "agenticAi") && has("masArchitecture", "heterarchical", "federated", "market", "holonic"), appliesBecause: "multiple agents coordinate as peers", overlaps: ["mcp", "fipaAcl"] },
  { key: "fipaAcl", name: "FIPA-ACL", organization: "FIPA (IEEE Computer Society standards committee)", attribution: "public", domain: "agent", covers: "Agent communication language.", appliesWhen: (_a, has) => has("aiTechnologyType", "agenticAi"), appliesBecause: "multi-agent system", overlaps: ["a2a"] },
  { key: "iso42001", name: "ISO/IEC 42001 — AI management systems", organization: "ISO/IEC", committee: "ISO/IEC JTC 1/SC 42", attribution: "public", domain: "ai-governance", covers: "Requirements for establishing and improving an AI management system.", url: "https://www.iso.org/standard/42001", appliesWhen: (_a, has) => has("maturity", "scaling", "fullyScaled") || has("regulatedProcess", "yes"), appliesBecause: "AI in production or in a regulated process needs managed governance", overlaps: ["nistAiRmf"], complements: ["iso23894"], addresses: ["documentation", "competency", "conformity"] },
  { key: "iso23894", name: "ISO/IEC 23894 — AI risk management", organization: "ISO/IEC", committee: "ISO/IEC JTC 1/SC 42", attribution: "public", domain: "ai-governance", covers: "Guidance on managing risks related to AI, aligned with ISO 31000.", url: "https://www.iso.org/standard/77304.html", appliesWhen: (a) => a.safetyCritical === "yes", appliesBecause: "the use case is safety-critical", overlaps: ["nistAiRmf"], complements: ["iso42001", "isoTr5469"], addresses: ["safetyRisk"] },
  { key: "nistAiRmf", name: "NIST AI RMF (AI 100-1)", organization: "NIST", attribution: "public", domain: "ai-governance", covers: "Voluntary framework for managing AI risks (Govern, Map, Measure, Manage).", url: "https://www.nist.gov/itl/ai-risk-management-framework", appliesWhen: () => true, appliesBecause: "applies to any deployed AI system", overlaps: ["iso42001", "iso23894"], addresses: ["safetyRisk", "documentation"] },
  { key: "isoTr5469", name: "ISO/IEC TR 5469 — Functional safety and AI systems", organization: "ISO/IEC", committee: "ISO/IEC JTC 1/SC 42 with IEC TC 65/SC 65A", attribution: "public", domain: "safety", covers: "Properties, risk factors and methods for AI in safety-related functions.", appliesWhen: (a, has) => a.safetyCritical === "yes" && has("aiTechnologyType", "taskSpecificMl", "foundationModel", "agenticAi"), appliesBecause: "learned components in a safety-critical function", complements: ["iec61508", "iso23894"], addresses: ["safetyRisk", "testMethods"] },
  { key: "iec62443", name: "ISA/IEC 62443 — Industrial cybersecurity", organization: "ISA / IEC", committee: "ISA99 committee; IEC TC 65/WG 10", attribution: "public", domain: "cybersecurity", covers: "Security for industrial automation and control systems.", appliesWhen: (_a, has) => has("gapCategories", "cybersecurity") || has("deploymentLocation", "publicCloud", "hybrid"), appliesBecause: "cybersecurity concerns or cloud connectivity", addresses: ["cybersecurity"] },
  { key: "iso10218", name: "ISO 10218 / RIA R15.06 — Industrial robots", organization: "ISO / ANSI-RIA", committee: "ISO/TC 299", attribution: "public", domain: "safety", covers: "Safety requirements for industrial robots and robot systems.", url: "https://www.iso.org/standard/73933.html", appliesWhen: (_a, has) => has("aiTechnologyType", "physicalAi") && has("embodiment", "robotArm", "cobot", "fixedCell", "humanoid"), appliesBecause: "robot system", complements: ["isoTs15066", "iso13849"], addresses: ["safetyRisk"] },
  { key: "isoTs15066", name: "ISO/TS 15066 — Collaborative robots", organization: "ISO", committee: "ISO/TC 299", attribution: "public", domain: "safety", covers: "Safety requirements for collaborative robot applications.", url: "https://www.iso.org/standard/62996.html", appliesWhen: (_a, has) => has("humanProximity", "sharedWorkspace") || has("embodiment", "cobot"), appliesBecause: "shared human–robot workspace", complements: ["iso10218"], addresses: ["safetyRisk"] },
  { key: "iec61508", name: "IEC 61508 — Functional safety of E/E/PE systems", organization: "IEC", committee: "IEC TC 65/SC 65A", attribution: "public", domain: "safety", covers: "Lifecycle requirements for safety-related electrical/electronic/programmable systems.", url: "https://webstore.iec.ch/en/publication/5515", appliesWhen: (a, has) => a.safetyCritical === "yes" && has("systemInteraction", "controlsEquipment", "sendsCommands"), appliesBecause: "the AI influences a safety-related control function", complements: ["iso13849", "isoTr5469"], addresses: ["safetyRisk", "conformity"] },
  { key: "iso13849", name: "ISO 13849 — Safety-related parts of control systems", organization: "ISO", committee: "ISO/TC 199", attribution: "public", domain: "safety", covers: "Design and validation of safety-related control parts (performance levels).", url: "https://www.iso.org/standard/73481.html", appliesWhen: (a, has) => a.safetyCritical === "yes" && has("isa95Level", "l1", "l2"), appliesBecause: "safety-related machine control", complements: ["iso10218", "iec61508", "iso12100"], addresses: ["safetyRisk"] },
  { key: "iso12100", name: "ISO 12100 — Safety of machinery", organization: "ISO", committee: "ISO/TC 199", attribution: "public", domain: "safety", covers: "General principles for risk assessment and risk reduction in machinery.", url: "https://www.iso.org/standard/51528.html", appliesWhen: (a, has) => a.safetyCritical === "yes" && has("aiTechnologyType", "physicalAi"), appliesBecause: "machinery risk assessment", complements: ["iso13849"], addresses: ["safetyRisk"] },
  { key: "iso13485", name: "ISO 13485 / FDA QMSR (21 CFR 820)", organization: "ISO / FDA", committee: "ISO/TC 210", attribution: "public", domain: "quality-regulatory", covers: "Quality management for medical devices; the FDA QMSR incorporates ISO 13485.", appliesWhen: (_a, has) => has("businessSector", "medicalDevices"), appliesBecause: "medical device manufacturing", complements: ["iso14971", "gamp5"], addresses: ["conformity", "documentation"] },
  { key: "iso14971", name: "ISO 14971 — Medical device risk management", organization: "ISO", committee: "ISO/TC 210", attribution: "public", domain: "quality-regulatory", covers: "Risk management for medical devices.", appliesWhen: (_a, has) => has("businessSector", "medicalDevices"), appliesBecause: "medical device manufacturing", complements: ["iso13485"], addresses: ["safetyRisk"] },
  { key: "gamp5", name: "ISPE GAMP 5", organization: "ISPE", attribution: "public", domain: "quality-regulatory", covers: "Risk-based approach to compliant GxP computerized systems, incl. AI/ML guidance.", appliesWhen: (_a, has) => has("businessSector", "biomanufacturing", "medicalDevices") || has("regulatoryFramework") , appliesBecause: "GxP-regulated computerized system", addresses: ["conformity", "documentation", "testMethods"] },
  { key: "iso22400", name: "ISO 22400 — Manufacturing operations KPIs", organization: "ISO", committee: "ISO/TC 184/SC 5", attribution: "public", domain: "metrics", covers: "Key performance indicators for manufacturing operations management (e.g. OEE).", appliesWhen: (_a, has) => has("gapCategories", "metricsKpis") || has("quantifiedBenefit", "throughput", "downtime", "cycleTime"), appliesBecause: "throughput/downtime KPIs are claimed or metrics are a reported gap", addresses: ["metricsKpis", "terminology"] },
  { key: "iso8000", name: "ISO 8000 — Data quality", organization: "ISO", committee: "ISO/TC 184/SC 4", attribution: "public", domain: "data-model", covers: "Data quality principles, vocabulary and measurement.", appliesWhen: (_a, has) => has("dataInteropChallenges", "dataQuality", "contextualization") || has("barriersToScale", "dataAvailability"), appliesBecause: "data quality or contextualization is a reported challenge", addresses: ["dataFormats", "terminology"] },
  { key: "semiE10", name: "SEMI E10 / E30 (GEM) / E5 (SECS)", organization: "SEMI", attribution: "public", domain: "connectivity", covers: "Equipment reliability metrics and host–equipment communication in semiconductor fabs.", appliesWhen: (_a, has) => has("businessSector", "semiconductor"), appliesBecause: "semiconductor fab equipment", addresses: ["metricsKpis", "dataFormats"] },
  { key: "astmF42", name: "ASTM F42 / ISO/ASTM 52900 series", organization: "ASTM / ISO", committee: "ASTM F42; ISO/TC 261", attribution: "public", domain: "quality-regulatory", covers: "Additive manufacturing terminology, process and qualification standards.", appliesWhen: (_a, has) => has("processType", "additive"), appliesBecause: "additive manufacturing process", addresses: ["terminology", "testMethods", "conformity"] },
  { key: "vdi2653", name: "VDI/VDE 2653 — Multi-agent systems in industrial automation", organization: "VDI/VDE", attribution: "public", domain: "agent", covers: "Fundamentals, development and application of industrial multi-agent systems.", appliesWhen: (_a, has) => has("aiTechnologyType", "agenticAi"), appliesBecause: "multi-agent system", addresses: ["terminology"] },
  { key: "iso10303", name: "ISO 10303 STEP (AP242) / QIF", organization: "ISO / DMSC", committee: "ISO/TC 184/SC 4", attribution: "public", domain: "data-model", covers: "Product and quality information models for CAD, PMI and inspection data.", appliesWhen: (_a, has) => has("subDomain", "designEngineering", "qualityControl") && has("dataSources", "engineering", "quality"), appliesBecause: "design or inspection data exchange", addresses: ["dataFormats"] },
];

export const STANDARDS_BY_KEY = new Map(STANDARDS.map((s) => [s.key, s]));

export function standardLabel(key: string): string {
  return STANDARDS_BY_KEY.get(key)?.name ?? key;
}

/** Keys from every form question that names standards or protocols. */
export const STANDARD_QUESTIONS = ["standardsUsed", "functionalSafetyStandards", "coordinationProtocol"];

/** Standards a use case reports using (known keys plus free-text entries). */
export function reportedStandards(a: Answers): string[] {
  const out: string[] = [];
  for (const qid of STANDARD_QUESTIONS) {
    const q = getQuestion(qid);
    if (!q) continue;
    for (const k of answerKeys(q, a[qid])) if (!["none", "noneYet", "custom"].includes(k)) out.push(k);
  }
  return [...new Set(out)];
}

const STOP = /^(and|the|for|with|series|standards?|of|in|to|a|an)$/i;
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Patterns that count as a mention of a standard in free text: the whole
 *  short name ("opc ua", "isa-95"), any word of four or more letters, any
 *  all-caps acronym of three or more characters ("DDS", "MQTT", "A2A") and
 *  any numeric designation of four or more digits ("62541", "23247"). All are
 *  matched on word boundaries so "UA" never fires on "quality". */
export function mentionPatterns(nameOrKey: string): RegExp[] {
  const base = nameOrKey.split(/[—(]/)[0].trim();
  const out = new Set<string>();
  if (base.length >= 3) out.add(escapeRe(base.toLowerCase()).replace(/\s+/g, "\\s+"));
  for (const raw of nameOrKey.split(/[\s/,()—]+/)) {
    const t = raw.trim();
    if (!t || STOP.test(t)) continue;
    if (/^\d{4,}$/.test(t) || /^[A-Z][A-Z0-9-]{2,}$/.test(t) || /^[A-Za-z][A-Za-z-]{3,}$/.test(t)) out.add(escapeRe(t.toLowerCase()));
  }
  return [...out].map((p) => new RegExp(`(^|[^a-z0-9])${p}(?![a-z0-9])`, "i"));
}

/** True when free text names the standard (by catalog record or raw key). */
export function mentionsStandard(text: string, s: StandardRecord | string): boolean {
  if (!text) return false;
  const name = typeof s === "string" ? s : s.name;
  return mentionPatterns(name).some((re) => re.test(text));
}
