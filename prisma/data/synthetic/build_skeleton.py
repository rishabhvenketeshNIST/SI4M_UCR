"""Builds the categorical skeleton for 200 synthetic use cases.

Each seed fixes the dimensions that must be coherent with the title (process
type, sector, sub-domain, AI technology type, ISA-95 level); the script then
assigns every other categorical answer with coherence rules and stratified
randomness so every option of every question is represented, and lists the
free-text fields a writer must supply per record (`textFields`).

Run:  python prisma/data/synthetic/build_skeleton.py
Out:  skeleton.json, batch-N.skeleton.json (N = 1..8, 25 records each)
"""

import json
import random
import re
from collections import Counter
from pathlib import Path

random.seed(20261118)
OUT = Path(__file__).parent

# title | process/sector codes | sub-domains | AI types | ISA levels
# codes: DM discrete, CM continuous, BM batch, AM additive (process type);
# AU automotive, AD aerospace+defense, SC semiconductor, MD medical devices,
# CG consumer goods; Other:X = free-text sector (mapped below where the form has it)
SEEDS = """
Reinforcement-learning power control for an induction reheating furnace in a forging line | CM,Other:Steel | PO | ML,WM | 2
Dynamic job-shop scheduling agent for a high-mix CNC machine shop | DM | PO,PP | AG,ML | 3
Vision-based hot ingot tracking across crane bays in a steelworks | CM,Other:Steel | PO | ML | 2,3
LLM alarm-triage copilot for laser powder bed fusion operators | AM,AD | PO | FM,AG | 2,3
Real-time OEE loss attribution from PLC signals on bottling lines | CG,Other:Food & Beverage | PO | ML | 2,3
Autonomous mobile robot fleet orchestration for line-side material delivery | AU | PO | PH,AG | 2,3
Changeover sequencing optimizer across SKUs for snack packaging lines | CG,Other:Food & Beverage | PO | ML | 3
Golden-batch trajectory advisor for pharmaceutical fluid-bed drying | BM,Other:Pharmaceuticals | PO | ML | 2
Humanoid robot pilot for tote handling in intralogistics | AU,DM | PO | PH | 1,2
Natural-language shift handover summaries generated from MES events | DM | PO | FM | 3
Closed-loop melt pool control in directed energy deposition | AM | PO,QC | ML | 1,2
Energy-aware production scheduling under time-of-use electricity tariffs | CM,Other:Chemicals | PO | ML,AG | 3,4
Soft sensor for API concentration from feeder data in continuous tablet manufacturing | BM,Other:Pharmaceuticals | PO,QC | ML | 2
Multi-agent coordination of mixed-vendor AMRs and conveyors | DM | PO | AG,PH | 2,3
Digital-twin what-if simulation for line rebalancing after demand shifts | AU | PO,PP | WM | 3
Cobot bin-picking of deformable food items with vision-guided grasping | CG,Other:Food & Beverage | PO | PH,ML | 1
Semiconductor fab dispatching with learned lot prioritization | SC | PO | ML,AG | 3
Voice-driven work-instruction assistant for assembly operators | DM,MD | PO | FM | 3
Anomaly detection on extruder sensor streams for plastic film production | CM | PO,QC | ML | 2
Paper machine web-break prediction from multivariate time series | CM,Other:Pulp & Paper | PO,MA | ML | 2,3
Cement kiln combustion optimization with model-predictive reinforcement learning | CM,Other:Building Materials | PO | ML,WM | 2
Robotic welding path adaptation from seam-tracking vision | AU,DM | PO | PH,ML | 1
Autonomous forklift pilot in a finished-goods warehouse | CG | PO,SCH | PH | 2,3
LLM-generated PLC code scaffolding for packaging machine variants | DM | PO,DE | FM | 2
Operator-facing copilot answering questions over historian data | CM,Other:Chemicals | PO | FM,AG | 3
Bioreactor feeding strategy optimization with Gaussian process models | BM,Other:Biopharma | PO | ML | 2
Layered knowledge-graph digital twin of an engine assembly line | AU | PO | WM | 3,4
Micro-stoppage root-cause clustering on high-speed filling lines | CG,BM | PO | ML | 3
Adaptive machining parameter tuning from spindle load signals | AD,DM | PO,PP | ML | 1,2
Autonomous crane scheduling in a steel coil yard | CM,Other:Steel | PO,SCH | AG,ML | 3
Transformer-based virtual metrology for plasma etch chambers | SC | PO,QC | ML | 2,3
Glass furnace temperature profile optimization | CM,Other:Glass | PO | ML,WM | 2
Textile loom stoppage prediction and operator dispatch | DM,Other:Textiles | PO,MA | ML | 2,3
Generative scheduling assistant for aircraft final assembly stations | AD | PO | FM,AG | 3,4
Vision-based kitting verification before robotic cell start | AU | PO,QC | ML | 1,2
Tire-building drum setup optimization from historical build data | AU,Other:Rubber | PO | ML | 2
Agentic maintenance-aware rescheduling after unplanned downtime | DM | PO,MA | AG | 3
Humanoid robot for machine tending at a contract machining shop | DM | PO | PH | 1,2
Spray-booth paint parameter recommendation to cut rework | AU | PO,QC | ML | 2
Brewing fermentation end-point prediction | BM,Other:Food & Beverage | PO | ML | 2,3
Vision weld defect detection on automotive body-shop lines | AU | QC | ML | 1,2
Wafer-map defect pattern classification with unknown-class routing | SC | QC | ML | 3
VLM-assisted root-cause narratives for cosmetic defects on consumer electronics | CG,Other:Electronics | QC | FM | 3
In-situ photodiode melt-pool defect detection for laser powder bed fusion | AM,AD | QC | ML | 1,2
AI-assisted X-ray inspection of castings for porosity | AU,DM | QC | ML | 2
Composite layup gap and overlap detection on automated fiber placement heads | AD | QC | ML | 1,2
Deep-learning visual inspection of Class III implant surfaces | MD | QC,CCA | ML | 2,3
Acoustic end-of-line test classification for electric motors | AU,DM | QC | ML | 2
Few-shot defect detection for low-volume aerospace machined parts | AD | QC | FM,ML | 2
Seam and fill-level inspection on can seamers | CG,Other:Food & Beverage | QC | ML | 1,2
Predicting tablet dissolution from PAT spectra for real-time release | BM,Other:Pharmaceuticals | QC | ML | 2,3
Automated optical inspection recipe tuning via Bayesian optimization | SC,Other:Electronics | QC,PP | ML | 2
SPC drift detection with autoencoders across hundreds of critical-to-quality characteristics | DM | QC | ML | 3
Knowledge-graph root-cause analysis linking defects to tooling and material lots | AU | QC | WM,ML | 3,4
Label and print verification on pharmaceutical packaging lines | BM,Other:Pharmaceuticals | QC,CCA | ML | 1,2
Thermal-image anomaly detection in continuous galvanizing | CM,Other:Steel | QC | ML | 1,2
GAN-generated defect images to augment scarce training data | DM,AU | QC | ML | 3
LLM extraction of nonconformance trends from free-text quality reports | AD | QC,CCA | FM | 3,4
Inline 3D scan-to-CAD comparison for machined housings | DM | QC | ML,WM | 2
Surface defect detection on coated steel strip at line speed | CM,Other:Steel | QC | ML | 1
Fabric defect detection on textile inspection frames | DM,Other:Textiles | QC | ML | 1,2
Predicting leak-test outcomes from assembly torque traces | AU | QC | ML | 2,3
Hyperspectral foreign-object detection in food processing | CG,Other:Food & Beverage | QC,EHS | ML | 1
Human-AI teaming for borderline cosmetic defect adjudication | CG,Other:Electronics | QC | ML | 2,3
PCB solder-joint inspection with transfer-learned CNNs | DM,Other:Electronics | QC | ML | 1,2
Gaussian-process uncertainty flags to reduce metrology sampling | SC | QC | ML | 3
Prescriptive parameter corrections from injection-molding quality drift | DM,CG | QC,PO | ML | 2
Agentic CAPA drafting from deviation records | MD,BM | QC,CCA | AG,FM | 4
Vision inspection of battery cell electrode coating | AU,Other:Batteries | QC | ML | 1,2
Wood panel grading with multi-camera classification | DM,Other:Wood Products | QC | ML | 1,2
Vibration-based quality prediction in friction stir welding | AD | QC | ML | 1,2
Audit-ready model monitoring for validated inspection systems | MD | QC,CCA | ML | 3
Automated cosmetic grading of refurbished smartphones | CG,Other:Electronics | QC,CE | ML | 2,3
Explainable CNN inspection for pharmaceutical glass vials | BM,Other:Pharmaceuticals | QC | ML | 1,2
Ultrasonic weld inspection assistance for pipe mills | CM,Other:Steel | QC | ML | 2
Camera-based fastener presence check on truck chassis | AU | QC | ML | 1,2
Multi-modal inspection fusing vision and torque data for gearbox assembly | AU,DM | QC | FM,ML | 2
Statistical digital twin of a coating line for virtual quality release | BM,Other:Pharmaceuticals | QC,CCA | WM,ML | 3
Vibration-based predictive maintenance for CNC spindle motors | DM | MA | ML | 1,2
LLM maintenance copilot grounded in OEM manuals and work-order history | DM,AU | MA | FM,AG | 3
Remaining-useful-life estimation for industrial robot gearboxes | AU | MA | ML | 2,3
Agentic work-order creation and parts pre-ordering from anomaly alerts | CG | MA,SCH | AG | 3,4
Acoustic leak detection for compressed-air systems | DM | MA,EHS | ML | 1
Thermal camera monitoring of switchgear and motor control centers | CM,Other:Chemicals | MA,EHS | ML | 1,2
Pump cavitation detection from motor current signatures | CM,Other:Chemicals | MA | ML | 1,2
Predictive maintenance for semiconductor vacuum pumps | SC | MA | ML | 2,3
Hybrid physics-ML prognostics for gas turbine blades in MRO | AD | MA | WM,ML | 3
Natural-language search over twenty years of maintenance logs | CM,Other:Pulp & Paper | MA | FM | 3,4
Conveyor belt wear prediction from vision and motor current data | CG | MA | ML | 1,2
Drone-based inspection of overhead cranes with defect detection | CM,Other:Steel | MA,EHS | PH,ML | 1,2
Tool wear monitoring for drilling composite-titanium stacks | AD | MA,QC | ML | 1,2
Transformer models on multivariate sensor streams for cleanroom HVAC fault detection | SC,MD | MA | ML | 2,3
Maintenance scheduling optimization across a multi-plant network | AU | MA,PO | ML,AG | 4
Augmented-reality guided repair with VLM part recognition | DM | MA | FM | 3
Bearing fault diagnosis with few labeled failures using autoencoders | CM | MA | ML | 1,2
Fleet-wide anomaly detection for injection molding machines via a cloud historian | DM,CG | MA | ML | 3,5
Chatbot for spare-parts identification from photos | DM | MA,SCH | FM | 3,4
Oil analysis trend interpretation with gradient boosting | CM,Other:Mining & Metals | MA | ML | 3
Predicting press-line die failures from stroke-force curves | AU | MA | ML | 1,2
Condition monitoring for an AGV fleet from drive telemetry | DM | MA | ML | 2,3
Robot joint backlash detection from controller telemetry | AU | MA | ML | 1,2
Reliability-centered maintenance plan generation with LLM reasoning | AD | MA | FM,AG | 4
Condition monitoring of wind-turbine-blade molds at a composites manufacturer | Other:Energy Equipment,DM | MA | ML | 1,2
Predictive maintenance on legacy stamping presses without sensor retrofits | AU | MA | ML | 1,2
Steam trap failure detection with wireless acoustic sensors | CM,Other:Chemicals | MA,EHS | ML | 1
Digital twin of a paint-shop oven for predictive burner maintenance and energy | AU | MA,PO | WM | 2,3
Demand forecasting for make-to-stock components at a mid-size job shop | DM | SCH | ML | 4
Supplier risk monitoring agent scanning news, weather and lead-time signals | AU,AD | SCH | AG,FM | 4,5
Multi-echelon inventory optimization for spare parts | CM,Other:Mining & Metals | SCH,MA | ML | 4
LLM purchase-order exception handling from supplier emails | DM | SCH | FM,AG | 4
Graph neural network for tier-2 supplier disruption propagation | AU | SCH | ML,WM | 4,5
Container ETA prediction for inbound components | CG | SCH | ML | 4,5
Autonomous replenishment agent for shop-floor consumables | DM | SCH,PO | AG | 3,4
Bill-of-materials cost forecasting under commodity volatility | DM,AD | SCH | ML | 4
Vision-based receiving inspection and ASN reconciliation | CG | SCH,QC | ML | 2,3
Digital-twin scenario planning for dual-sourcing decisions | SC | SCH | WM | 4,5
Order promising with learned lead-time distributions | DM | SCH | ML | 4
LLM classification of parts into tariff codes for customs compliance | CG,DM | SCH,CCA | FM | 4
Pallet-level RFID anomaly detection for inventory shrinkage | CG | SCH | ML | 2,3
Agent-negotiated dock slot booking with carriers | AU | SCH | AG | 4,5
Yard truck routing with reinforcement learning | CM,Other:Steel | SCH,PO | ML,PH | 2,3
Material substitution recommendations for shortage parts | DM,Other:Electronics | SCH,DE | FM,WM | 4
Cold-chain excursion prediction for biologics shipments | BM,Other:Biopharma | SCH,CCA | ML | 4,5
Clustering supplier quality data to prioritize audits | MD | SCH,CCA | ML | 4
Collaborative forecasting portal with ML baselines for SME suppliers | DM | SCH | ML | 4,5
Capacity-constrained master production scheduling with explainable recommendations | AU | SCH,PP | ML,AG | 4
Generative design for lightweight brackets with manufacturability constraints | AD,AM | DE | ML,WM | 4
LLM-assisted CAD model generation from engineering requirements | DM | DE | FM | 4
Surrogate models replacing CFD in heat-exchanger design loops | CM,Other:HVAC Equipment | DE | ML,WM | 4
Requirements-to-test-case traceability with LLM extraction | AD,MD | DE,CCA | FM | 4
Design-for-additive feasibility scoring of legacy parts | AM,AD | DE,PP | ML | 4
Physics-informed neural networks for weld distortion prediction | AD,DM | DE,PP | WM | 4
Engineering change impact analysis over a product knowledge graph | AU | DE | WM,FM | 4
GAN-generated microstructure candidates for alloy development | CM,Other:Materials | DE | ML | 4,5
Tolerance stack-up optimization with Bayesian methods | MD | DE | ML | 4
VLM review of engineering drawings against GD&T conventions | DM | DE,QC | FM | 4
Fine-tuned LLM for PLC code review and coding-standard compliance | DM | DE,PO | FM | 2,4
Simulation-driven design-of-experiments agent for injection mold cooling layouts | CG,DM | DE | AG,WM | 4
Battery pack thermal design surrogate using Gaussian process regression | AU,Other:Batteries | DE | ML | 4
Automated FMEA drafting from field failure data | AU | DE,QC | FM,ML | 4
Semiconductor layout hotspot prediction with CNNs | SC | DE,QC | ML | 4
Topology optimization of lattice structures for medical implants | MD,AM | DE | ML,WM | 4
Reverse engineering of legacy spare parts from 3D scans | AD,DM | DE,CE | ML,WM | 4
Natural-language query interface to PLM for design reuse | DM | DE | FM | 4
AI-generated CAM toolpaths for 3-axis prismatic parts | DM | PP | ML,FM | 4
Cutting parameter recommendation from historian and tool-vendor data | AD,DM | PP | ML | 3,4
Process-parameter window prediction for new laser powder bed fusion alloys | AM | PP | ML,WM | 3
LLM-drafted standard work instructions from video and SOPs | DM,CG | PP | FM | 3
Assembly sequence planning with graph neural networks | AU | PP | ML,WM | 4
Routing and work-center assignment for custom fabrication quotes | DM | PP,SCH | ML | 4
Cycle-time estimation for quoting from CAD features | DM | PP | ML | 4
Fixture design assistance with VLM-driven suggestions | AD | PP,DE | FM | 4
Digital-twin commissioning of a new packaging line before installation | CG | PP | WM | 2,3
Process capability prediction when transferring a product between plants | MD | PP,QC | ML | 3,4
Agentic process recipe transfer between semiconductor tools | SC | PP | AG,ML | 3
Sheet-metal nesting optimization with reinforcement learning | DM | PP | ML | 3
Robot program generation from CAD for welding cells | AU,DM | PP | FM,PH | 2,4
Learned heat-treatment recipe optimization for forgings | AD,CM | PP,PO | ML | 2,3
Batch recipe scale-up prediction from pilot-plant data | BM,Other:Chemicals | PP | ML,WM | 3,4
Line-balancing copilot for mixed-model assembly | AU | PP,PO | FM,ML | 3
PPE compliance detection at cell entrances | DM | EHS | ML | 1,2
Pose-estimation ergonomics risk scoring on assembly stations | AU | EHS | ML | 2,3
Forklift-pedestrian proximity alerts with edge vision | CG | EHS | ML | 1
LLM near-miss report classification and trend detection | CM,Other:Chemicals | EHS | FM | 3,4
Gas leak detection and dispersion prediction with hybrid models | CM,Other:Chemicals | EHS | WM,ML | 1,2
Fatigue detection for shift workers via wearable data | CM,Other:Mining & Metals | EHS | ML | 3
Restricted-zone intrusion detection around robotic cells | AU | EHS | ML | 1
Permit-to-work assistant with LLM-generated safety checklists | CM,Other:Oil & Gas | EHS,CCA | FM,AG | 3,4
Dust explosion risk monitoring in powder handling | BM,Other:Food & Beverage | EHS | ML | 1,2
Noise exposure mapping from fixed and mobile sensors | DM | EHS | ML | 2,3
Autonomous robot for confined-space inspection | CM,Other:Chemicals | EHS,MA | PH,ML | 1
Heat stress prediction for foundry workers | DM,Other:Foundry | EHS | ML | 2,3
Incident investigation copilot drawing on historian and camera data | AU | EHS | FM,AG | 3
Camera-based hand-safety detection on press brakes | DM | EHS | ML | 1
LLM-assisted batch record review for exception triage | BM,Other:Pharmaceuticals | CCA,QC | FM | 3,4
Agentic conversion of paper batch records into structured records | BM,Other:Pharmaceuticals | CCA | AG,FM | 4
Automated evidence collection for ISO 9001 audits from MES and QMS | DM | CCA | AG,FM | 4
Export-control classification assistant for engineering documents | AD | CCA | FM | 4
Continuous compliance monitoring of validated inspection models | MD | CCA,QC | ML | 3
Traceability reconstruction for product recalls using graph queries | CG,Other:Food & Beverage | CCA,SCH | WM | 4
Supplier certificate-of-analysis parsing and specification checking | BM,Other:Chemicals | CCA,SCH | FM,ML | 4
Emissions reporting automation from utility and process data | CM,Other:Steel | CCA,EHS | ML | 4
Audit-trail anomaly detection in GMP electronic records | BM,Other:Pharmaceuticals | CCA | ML | 3,4
Standards conformity Q&A assistant for machinery CE marking | DM | CCA,DE | FM | 4
Vision verification of UDI labeling on medical devices | MD | CCA,QC | ML | 1,2
AI-drafted deviation reports with human sign-off | MD,BM | CCA | FM | 3,4
Conflict-minerals and ESG supplier questionnaire analysis | Other:Electronics,CG | CCA,SCH | FM | 4,5
Model-card and validation documentation generator for shop-floor AI | DM | CCA | FM,AG | 4
Vision-guided robotic disassembly of EV battery packs | AU,Other:Batteries | CE | PH,ML | 1,2
AI inspection to grade returned electric motors for remanufacturing | DM,AU | CE,QC | ML | 2,3
Learned disassembly sequences from human demonstration | CG,Other:Electronics | CE | PH,ML | 1,2
Hyperspectral sorting of mixed plastics for recycling | CM,Other:Plastics Recycling | CE | ML | 1
Predicting remaining life of returned components for reuse decisions | AD | CE,MA | ML | 3,4
LLM-assisted digital material passport generation | DM,CG | CE,CCA | FM | 4,5
Robotic e-waste disassembly with tool switching and hidden-fastener detection | CG,Other:Electronics | CE | PH,AG | 1,2
Scrap-rate reduction via prescriptive process tuning in die casting | AU | CE,PO | ML | 2
Reverse-logistics demand forecasting for remanufacturing cores | AU,DM | CE,SCH | ML | 4
Knowledge graph of material composition for recyclability-aware design | CG | CE,DE | WM | 4
Digital twin for energy and water optimization in a textile dyehouse | DM,Other:Textiles | CE,PO | WM,ML | 2,3
Agentic matching of production byproducts to industrial-symbiosis partners | CM,Other:Chemicals | CE,SCH | AG,FM | 5
""".strip().splitlines()
assert len(SEEDS) == 200, len(SEEDS)

PROCESS = {"DM": "discrete", "CM": "continuous", "BM": "batch", "AM": "additive"}
SECTOR = {"AU": "automotive", "AD": "aerospace", "SC": "semiconductor", "MD": "medicalDevices", "CG": "consumerGoods"}
OTHER_SECTOR = {  # free-text sectors → form sector key where one exists, else keep free text
    "Food & Beverage": "foodBeverage", "Biopharma": "biomanufacturing", "Chemicals": "chemicalsMaterials",
    "Materials": "chemicalsMaterials", "HVAC Equipment": "machineryEquipment", "Energy Equipment": "machineryEquipment",
}
SUB = {"DE": "designEngineering", "PP": "processPlanning", "PO": "productionOperations", "QC": "qualityControl",
       "MA": "maintenanceAssetMgmt", "SCH": "supplyChainLogistics", "EHS": "ehs", "CCA": "complianceCertificationAudit", "CE": "circularEconomy"}
AI = {"ML": "taskSpecificMl", "FM": "foundationModel", "WM": "knowledgePhysicsModel", "AG": "agenticAi", "PH": "physicalAi"}

FORCE_PAUSED = {"Predictive maintenance on legacy stamping presses without sensor retrofits", "Camera-based hand-safety detection on press brakes"}

ROLES_BY_ORG = {
    "manufacturer": ["Plant manager", "Quality engineer", "Automation engineer", "Continuous improvement lead", "Maintenance manager", "Operations director", "Process engineer", "Digital transformation lead"],
    "technologyProvider": ["Product manager", "Solutions architect", "Head of applied AI", "Field application engineer"],
    "systemIntegrator": ["Project engineer", "Controls engineer", "Integration lead"],
    "researchAcademia": ["Research scientist", "Postdoctoral researcher", "Professor", "PhD candidate"],
    "government": ["Program manager", "Research engineer"],
    "tradeAssociationSdo": ["Standards program manager", "Technical director"],
    "publicPrivatePartnership": ["Technology manager", "Program lead"],
}
SUB_USERS = {
    "productionOperations": ["machineOperator", "supervisor", "processAutomationEngineer"],
    "qualityControl": ["qualityInspector", "processAutomationEngineer", "machineOperator"],
    "maintenanceAssetMgmt": ["maintenanceTechnician", "supervisor", "plantManager"],
    "supplyChainLogistics": ["supplyChainPlanner", "plantManager", "cLevel"],
    "designEngineering": ["processAutomationEngineer", "dataScientist"],
    "processPlanning": ["processAutomationEngineer", "supervisor"],
    "ehs": ["supervisor", "plantManager", "machineOperator"],
    "complianceCertificationAudit": ["qualityInspector", "plantManager", "itSpecialist"],
    "circularEconomy": ["processAutomationEngineer", "supplyChainPlanner", "plantManager"],
}
SUB_BENEFITS = {
    "productionOperations": ["throughput", "downtime", "cycleTime", "cost"],
    "qualityControl": ["quality", "scrap", "cost"],
    "maintenanceAssetMgmt": ["downtime", "cost"],
    "supplyChainLogistics": ["cost", "cycleTime", "throughput"],
    "designEngineering": ["engineeringEffort", "cycleTime"],
    "processPlanning": ["engineeringEffort", "cycleTime", "throughput"],
    "ehs": ["cost", "downtime"],
    "complianceCertificationAudit": ["engineeringEffort", "cost"],
    "circularEconomy": ["scrap", "cost"],
}
SUB_DATA = {
    "productionOperations": ["plc", "mes", "machineStatus", "processMeasurements", "scada"],
    "qualityControl": ["vision", "quality", "processMeasurements", "mes"],
    "maintenanceAssetMgmt": ["conditionMonitoring", "maintenance", "machineSensor", "plc"],
    "supplyChainLogistics": ["erp", "supplyChain", "external", "history"],
    "designEngineering": ["engineering", "documents", "history"],
    "processPlanning": ["engineering", "mes", "history", "machineStatus"],
    "ehs": ["vision", "operatorInput", "machineSensor", "documents"],
    "complianceCertificationAudit": ["documents", "quality", "mes", "erp"],
    "circularEconomy": ["vision", "engineering", "supplyChain", "quality"],
}
GAP_CATS = ["terminology", "testMethods", "metricsKpis", "dataFormats", "conformity", "competency", "safetyRisk", "documentation", "cybersecurity", "workforce"]
ROADMAP_ROWS = ["fundamental", "readiness", "evaluation", "guardrails", "humanAiTeaming", "taskSpecific", "derisking", "functionalSafety"]


def pick(options, weights=None, k=1):
    opts, ws = list(options), list(weights or [1] * len(options))
    out = []
    for _ in range(min(k, len(opts))):
        c = random.choices(opts, ws)[0]
        i = opts.index(c)
        opts.pop(i); ws.pop(i); out.append(c)
    return out


def w(options, weights):
    return random.choices(options, weights)[0]


def ml_types(title):
    t = title.lower(); out = []
    if re.search(r"vision|camera|image|inspection|defect|visual|thermal|x-ray|hyperspectral|pose|ppe|scan|photo|grading|label", t): out.append("cnn")
    if re.search(r"time series|sensor stream|vibration|current signature|acoustic|anomaly|drift|telemetry|signals|traces|stoppage|break", t): out.append(random.choice(["Autoencoder", "LSTM / sequence model", "Transformer (time series)"]))
    if re.search(r"forecast|predict|estimation|quot|cost|eta|dissolution|life|capability|end-point|outcome|risk scoring|stress|fatigue", t): out.append(random.choice(["Gradient boosting", "regression"]))
    if re.search(r"schedul|optimi|control|routing|nesting|dispatch|tuning|strategy", t): out.append("reinforcementLearning")
    if re.search(r"cluster|sorting|classification|grade|triage", t): out.append(random.choice(["clustering", "svm"]))
    if re.search(r"graph|network|bill-of-materials|propagation|sequence planning", t): out.append("Graph neural network")
    if re.search(r"gan|synthetic", t): out.append("gan")
    if re.search(r"gaussian|uncertainty|bayesian|surrogate", t): out.append("gaussianProcess")
    out = list(dict.fromkeys(out)) or pick(["regression", "svm", "clustering", "reinforcementLearning", "cnn", "gan", "gaussianProcess"], k=1)
    known = [k for k in out if k in {"regression", "svm", "clustering", "reinforcementLearning", "cnn", "gan", "gaussianProcess"}]
    other = [k for k in out if k not in known][:1]
    return (known[:2] + other) if known else [out[0]]


def fm_types(title):
    t = title.lower()
    if "cad" in t and "generation" in t: return ["cadGeneration"]
    if "plc" in t: return ["plcCodeGeneration"] if "generat" in t or "scaffold" in t else ["llm", "refinedIndustrialFm"]
    if re.search(r"multi-modal|fusing", t): return ["multiModal"]
    if re.search(r"vlm|vision|drawing|photo|image|camera|video", t): return ["vlm"]
    return ["llm"] + (["refinedIndustrialFm"] if random.random() < 0.2 else [])


def wm_types(title):
    t = title.lower()
    if re.search(r"knowledge graph|ontology|graph quer|traceab|impact analysis|material composition|graph neural", t): return ["ontologyKgCausality"]
    if re.search(r"physics-informed|hybrid|prognostic|surrogate|world", t): return ["physicsBased", "worldModel"] if random.random() < 0.4 else ["physicsBased"]
    return ["physicsBased"] if random.random() < 0.7 else ["worldModel"]


def build():
    records = []
    maturity_pool = (["conceptRd"] * 30 + ["pilotPoc"] * 66 + ["scaling"] * 50 + ["fullyScaled"] * 40 + ["pausedDiscontinued"] * 12)
    random.shuffle(maturity_pool)

    for n, line in enumerate(SEEDS, start=1):
        title, codes, subs, ais, isas = [p.strip() for p in line.split("|")]
        t = title.lower()
        process = None; sectors = []
        for c in codes.split(","):
            c = c.strip()
            if c in PROCESS: process = process or PROCESS[c]
            elif c in SECTOR:
                sectors.append(SECTOR[c])
                if c == "AD" and random.random() < 0.5: sectors.append("defense")
            elif c.startswith("Other:"):
                name = c[6:]
                sectors.append(OTHER_SECTOR.get(name, name))
        if not process: process = w(["discrete", "batch", "continuous", "hybrid"], [50, 15, 15, 20])
        if "AM" in codes and random.random() < 0.5: process = "additive"
        if not sectors: sectors = [w(["machineryEquipment", "engineeringServices", "consumerGoods"], [60, 25, 15])]
        if random.random() < 0.08: process = "hybrid"
        sectors = list(dict.fromkeys(sectors))

        sub_keys = [SUB[s.strip()] for s in subs.split(",")]
        ai_keys = [AI[a.strip()] for a in ais.split(",")]
        isa_keys = [f"l{i.strip()}" for i in isas.split(",")]
        if "physicalAi" in ai_keys and random.random() < 0.5: isa_keys = ["l0"] + isa_keys
        primary = sub_keys[0]

        maturity = "pausedDiscontinued" if title in FORCE_PAUSED else maturity_pool.pop()
        outcome = {
            "conceptRd": w(["tooEarly", "inconclusive", "partialSuccess"], [60, 25, 15]),
            "pilotPoc": w(["success", "partialSuccess", "inconclusive", "tooEarly", "unsuccessful"], [35, 35, 10, 15, 5]),
            "scaling": w(["success", "partialSuccess"], [65, 35]),
            "fullyScaled": w(["success", "partialSuccess"], [80, 20]),
            "pausedDiscontinued": w(["unsuccessful", "inconclusive", "partialSuccess"], [55, 30, 15]),
        }[maturity]

        org_types = pick(["manufacturer", "technologyProvider", "systemIntegrator", "researchAcademia", "government", "tradeAssociationSdo", "publicPrivatePartnership"],
                         [46, 20, 12, 12, 4, 3, 3], k=1 if random.random() < 0.8 else 2)
        if "manufacturer" not in org_types and "researchAcademia" in org_types: org_size = w(["na", "500plus", "100to500"], [50, 30, 20])
        else: org_size = w(["under20", "20to100", "100to500", "500plus", "na"], [8, 22, 30, 36, 4])

        regulated_bias = 0.8 if {"medicalDevices", "biomanufacturing", "Pharmaceuticals", "foodBeverage", "aerospace", "defense"} & set(sectors) else 0.15
        regulated = "yes" if random.random() < regulated_bias else "no"

        if re.search(r"prescriptive|optimi|schedul|recommend|control|tuning|replenish|routing|planning", t):
            goals = ["prescriptive"] + pick(["predictive", "diagnostic"], k=random.choice([0, 1]))
        elif re.search(r"predict|forecast|estimation|life|eta|risk|prognos", t):
            goals = ["predictive"] + pick(["prescriptive", "diagnostic"], k=random.choice([0, 1]))
        elif re.search(r"root-cause|diagnos|investigation|analysis|triage|fault", t):
            goals = ["diagnostic"] + pick(["descriptive", "prescriptive"], k=random.choice([0, 1]))
        else:
            goals = pick(["descriptive", "diagnostic", "predictive", "prescriptive"], [30, 30, 25, 15], k=random.choice([1, 1, 2]))

        if "physicalAi" in ai_keys: interaction = w(["fullyAutonomous", "humanOnTheLoop"], [40, 60])
        elif "agenticAi" in ai_keys: interaction = w(["humanInTheLoop", "humanOnTheLoop", "humanAiTeaming", "fullyAutonomous"], [35, 30, 20, 15])
        elif "foundationModel" in ai_keys: interaction = w(["humanInTheLoop", "humanAiTeaming"], [55, 45])
        else: interaction = w(["fullyAutonomous", "humanOnTheLoop", "humanInTheLoop", "humanAiTeaming"], [20, 35, 30, 15])

        safety_bias = 0.75 if primary == "ehs" or "physicalAi" in ai_keys else 0.45 if primary in ("productionOperations", "qualityControl", "maintenanceAssetMgmt") else 0.2
        if {"medicalDevices", "aerospace", "defense"} & set(sectors): safety_bias += 0.15
        safety = "yes" if random.random() < safety_bias else "no"

        users_pool = SUB_USERS[primary] + [r for r in ["processAutomationEngineer", "machineOperator", "maintenanceTechnician", "qualityInspector", "supervisor", "supplyChainPlanner", "plantManager", "cLevel", "dataScientist", "itSpecialist"] if r not in SUB_USERS[primary]]
        users = pick(users_pool, [10, 7, 5] + [1] * (len(users_pool) - 3), k=random.choice([1, 2, 2, 3]))
        if "foundationModel" in ai_keys and random.random() < 0.35: users = list(dict.fromkeys(users + ["dataScientist"]))
        if primary == "complianceCertificationAudit" and random.random() < 0.4: users = list(dict.fromkeys(users + ["itSpecialist"]))

        if maturity in ("conceptRd",) or outcome in ("tooEarly", "inconclusive"):
            benefits = ["notYetMeasured"]; percent = {}
        else:
            benefits = pick(SUB_BENEFITS[primary], k=random.choice([1, 2, 2, 3])); percent = {}
            for b in benefits:
                if random.random() < 0.8:
                    percent[b] = random.choice([4, 6, 8, 9, 11, 12, 14, 15, 17, 18, 20, 22, 25, 28, 30, 35, 40, 45])
        investment = {"conceptRd": w(["under50k", "50to250k", "na"], [40, 35, 25]), "pilotPoc": w(["under50k", "50to250k", "250kTo1m"], [35, 45, 20]),
                      "scaling": w(["50to250k", "250kTo1m", "over1m"], [30, 45, 25]), "fullyScaled": w(["250kTo1m", "over1m", "50to250k"], [45, 35, 20]),
                      "pausedDiscontinued": w(["under50k", "50to250k", "250kTo1m"], [40, 40, 20])}[maturity]
        payback = {"conceptRd": w(["unknown", "notAchieved"], [85, 15]), "pilotPoc": w(["under6mo", "6to18mo", "unknown", "over18mo"], [20, 35, 35, 10]),
                   "scaling": w(["under6mo", "6to18mo", "over18mo", "unknown"], [25, 45, 20, 10]), "fullyScaled": w(["under6mo", "6to18mo", "over18mo"], [35, 45, 20]),
                   "pausedDiscontinued": w(["notAchieved", "unknown"], [75, 25])}[maturity]

        barriers = pick(["dataAvailability", "lackOfTrust", "legacyIntegration", "organizational", "costRoi", "standardsInteroperability", "regulatory", "modelReliability", "safetyAssurance", "ioVerification", "databaseVerification"],
                        [30, 22, 22, 18, 14, 16, 8 if regulated == "no" else 20, 14, 10 if safety == "no" else 20, 8, 5], k=random.choice([1, 2, 2, 3]))
        data_interop = pick(["dataQuality", "labeling", "accessOwnership", "sharing", "contextualization", "legacyEquipment", "multiVendor", "vocabulary"], k=random.choice([1, 2])) if {"dataAvailability", "standardsInteroperability", "legacyIntegration"} & set(barriers) else []

        severity = w(["moderate", "severe", "catastrophic"], [50, 35, 15]) if safety == "yes" else ""
        training = "yes" if random.random() < (0.6 if safety == "yes" else 0.3) else "no"
        verification_scope = pick(["databaseVerified", "inputVerified", "outputVerified", "wholeSystem", "none"], [15, 30, 40, 20, 8 if maturity != "conceptRd" else 30], k=random.choice([1, 2]))
        if "none" in verification_scope: verification_scope = ["none"]
        verification_method = pick(["benchmark", "heldOut", "abShadow", "fieldTrial", "expertReview", "digitalTwinSim", "noneAdHoc"], [20, 30, 15, 25, 20, 10 if "knowledgePhysicsModel" not in ai_keys else 40, 8], k=random.choice([1, 2])) if random.random() < 0.8 else []
        if "noneAdHoc" in verification_method: verification_method = ["noneAdHoc"]
        monitoring_cadence = [w(["continuous", "periodic", "adHoc", "notMonitored"], [35, 35, 15, 15 if maturity in ("conceptRd", "pausedDiscontinued") else 5])]
        monitoring_scope = pick(["noFormal", "accuracy", "dataDrift", "modelDrift", "humanReview", "automatedValidation"], [8, 35, 20, 15, 30, 15], k=random.choice([1, 2])) if random.random() < 0.75 else []
        if "noFormal" in monitoring_scope or monitoring_cadence == ["notMonitored"]: monitoring_scope = ["noFormal"] if monitoring_scope else []
        failure_mgmt = pick(["continuesNormally", "humanTakesOver", "fallbackRules", "degraded", "mustStop", "safetyFallback", "unknown"], [30, 35, 25, 15, 5, 15 if safety == "yes" else 2, 5], k=random.choice([1, 2])) if random.random() < 0.75 else []

        std_pool = []
        if {"l0", "l1", "l2"} & set(isa_keys): std_pool += ["opcUa", "modbus", "profinet", "ethernetIp", "mtconnect", "mqtt", "sparkplug"]
        if "l3" in isa_keys: std_pool += ["isa95", "mqtt", "uns", "rest", "sql", "packml", "isa88"]
        if {"l4", "l5"} & set(isa_keys): std_pool += ["rest", "sql", "graphql", "isa95", "i3x"]
        if "agenticAi" in ai_keys: std_pool += ["mcp", "a2a"]
        if "knowledgePhysicsModel" in ai_keys: std_pool += ["rdfOwl", "aas", "iso23247", "automationml"]
        if "physicalAi" in ai_keys: std_pool += ["opcUa", "dds"]
        if random.random() < 0.25: std_pool += ["iso42001", "iso23894", "nistAiRmf"]
        standards = ["none"] if random.random() < 0.06 else pick(list(dict.fromkeys(std_pool)) or ["rest"], k=random.choice([1, 2, 2, 3, 4]))
        gap_cats = pick(GAP_CATS, [8, 20, 18, 16, 10, 6, 10 if safety == "no" else 18, 10, 6, 6], k=random.choice([1, 2, 2, 3]))
        critical = random.choice(gap_cats)
        future = pick(["fasterDeployment", "reducedCost", "interoperability", "trust", "regulatoryApproval", "aiPerformance", "scalability"], [20, 15, 18, 22, 8 if regulated == "no" else 20, 10, 15], k=random.choice([1, 2, 3]))
        priority = w(["benchmarks", "dataModel", "metadataProvenance", "ontology", "interopApi", "conformanceTesting", "implementationGuide"], [20, 16, 12, 12, 16, 12, 12])
        roadmap = {r: w(["near", "mid", "long", "na"], [35, 30, 15, 20]) for r in ROADMAP_ROWS}
        if safety == "yes": roadmap["functionalSafety"] = w(["near", "mid"], [70, 30])
        if "agenticAi" in ai_keys: roadmap["guardrails"] = w(["near", "mid"], [75, 25])
        if "knowledgePhysicsModel" in ai_keys: roadmap["derisking"] = w(["near", "mid"], [60, 40])
        roadmap_note_rows = pick(ROADMAP_ROWS, k=random.choice([0, 1, 1, 2]))
        roadmap_note_rows = [r for r in roadmap_note_rows if roadmap[r] != "na"]

        if {"l0", "l1"} & set(isa_keys): deploy = pick(["onDevice", "edge", "factoryServer"], [35, 45, 20], k=random.choice([1, 2]))
        elif {"l4", "l5"} & set(isa_keys): deploy = pick(["privateCloud", "publicCloud", "hybrid", "factoryServer"], [30, 30, 30, 10], k=1)
        else: deploy = pick(["edge", "factoryServer", "fog", "privateCloud", "hybrid"], k=random.choice([1, 2]))
        training_loc = [w(["onDevice", "edge", "factoryServer", "privateCloud", "publicCloud", "unknown"], [5, 10, 25, 25, 25, 10])]
        infra = pick(["verticalData", "horizontalData", "digitalThread", "knowledgeGraph", "none"], [35, 20, 15, 10 if "knowledgePhysicsModel" not in ai_keys else 40, 20], k=random.choice([1, 2]))
        if "none" in infra: infra = ["none"]
        rollout = {"conceptRd": "limited", "pilotPoc": "limited", "scaling": w(["site", "multiSite"], [60, 40]), "fullyScaled": w(["site", "multiSite"], [40, 60]), "pausedDiscontinued": "limited"}[maturity]
        availability = w(["continuous", "productionHours", "periodic", "onDemand"], [35, 30, 15, 20])
        data_sources = pick(SUB_DATA[primary] + ["operatorInput", "documents", "history", "energy"], k=random.choice([2, 3, 3, 4]))
        if "foundationModel" in ai_keys and "documents" not in data_sources: data_sources.append("documents")
        data_chars = pick(["realTime", "nearRealTime", "batch", "historical"], k=random.choice([1, 2])) + [w(["labeled", "partiallyLabeled", "unlabeled"], [35, 45, 20])]
        goal_fn = {"descriptive": ["monitor", "detectClassify"], "diagnostic": ["diagnose", "detectClassify"], "predictive": ["predict", "forecast"], "prescriptive": ["recommend", "optimize", "schedulePlan", "controlActuate"]}
        ai_fn = list(dict.fromkeys(sum([pick(goal_fn[g], k=1) for g in goals], []) + (["generate", "assistOperator"] if "foundationModel" in ai_keys else []) + (["autoExecute"] if interaction == "fullyAutonomous" else [])))[:3]
        ai_out = pick(["alert", "dashboard", "prediction", "recommendedAction", "setpoint", "controlCommand", "workOrder", "productionSchedule", "generatedText"],
                      [25, 20, 25, 25, 10, 10, 10 if primary == "maintenanceAssetMgmt" else 3, 10 if "schedul" in t else 3, 25 if "foundationModel" in ai_keys else 3], k=random.choice([1, 2]))
        sys_inter = [w(["readOnly", "recommendsToHumans", "sendsCommands", "controlsEquipment", "bidirectional"],
                       [20, 40 if interaction != "fullyAutonomous" else 10, 20, 25 if interaction == "fullyAutonomous" else 5, 15])]
        dev_approach = pick(["inHouse", "vendor", "coDeveloped", "openSource", "research"], [30, 30, 20, 20, 25 if "researchAcademia" in org_types else 8], k=random.choice([1, 2]))
        twin = "yes" if ("knowledgePhysicsModel" in ai_keys and "physicsBased" in wm_types(title)) or "twin" in t or random.random() < 0.12 else "no"
        lifecycle = w(["fixed", "periodicRetrain", "continuousRetrain", "onlineLearning", "manual", "vendorManaged", "unknown"], [20, 30, 12, 5, 12, 15, 6])

        rec = {
            "n": n, "title": title,
            "organizationType": org_types, "organizationSize": org_size,
            "contactConsent": "yes" if random.random() < 0.7 else "no",
            "submitterRole": random.choice(ROLES_BY_ORG[org_types[0]]),
            "publishName": "yes" if random.random() < 0.85 else "no",
            "maturity": maturity, "outcomeClassification": outcome, "regulatedProcess": regulated,
            "processType": process, "businessSector": sectors, "subDomain": sub_keys, "isa95Level": isa_keys,
            "priorApproach": w(["manual", "ruleBased", "notDone"], [50, 35, 15]),
            "priorEffort": w(["withinPersonHour", "fewPersonHours", "fewPersonDays", "longer", "na"], [22, 30, 25, 13, 10]),
            "analyticalGoal": goals, "aiTechnologyType": ai_keys,
            "taskSpecificMlTypes": ml_types(title) if "taskSpecificMl" in ai_keys else [],
            "foundationModelTypes": fm_types(title) if "foundationModel" in ai_keys else [],
            "knowledgePhysicsTypes": wm_types(title) if "knowledgePhysicsModel" in ai_keys else [],
            "interactionModel": interaction, "directUsers": users,
            "quantifiedBenefit": {"selected": benefits, "percent": percent},
            "investment": investment, "paybackPeriod": payback,
            "barriersToScale": barriers, "dataInteropChallenges": data_interop,
            "safetyCritical": safety, "severity": severity, "operatorTrainingRequired": training,
            "verificationScope": verification_scope, "verificationMethod": verification_method,
            "monitoringCadence": monitoring_cadence, "monitoringScope": monitoring_scope, "failureManagement": failure_mgmt,
            "standardsUsed": standards, "gapCategories": gap_cats, "criticalGap": critical,
            "futureStandardsImpact": future, "priorityOpportunity": priority,
            "roadmapPriorities": {"timeframe": roadmap, "notes": {}},
            "deploymentLocation": deploy, "trainingLocation": training_loc, "digitalInfrastructure": infra,
            "rolloutScale": rollout, "availability": availability, "dataSources": data_sources, "dataCharacteristics": data_chars,
            "aiFunction": ai_fn, "aiOutput": ai_out, "systemInteraction": sys_inter, "developmentApproach": dev_approach,
            "digitalTwinUsed": twin, "modelLifecycle": lifecycle,
        }
        if "agenticAi" in ai_keys:
            rec.update({
                "masArchitecture": pick(["hierarchical", "heterarchical", "holonic", "federated", "market", "blackboard", "pipeline"], [30, 12, 10, 10, 10, 10, 25], k=1),
                "agentCapabilities": pick(["perception", "planning", "toolCalling", "negotiation", "memory", "learning", "plcCodeGeneration"], [20, 30, 35, 8, 25, 15, 5 if "plc" not in t else 40], k=random.choice([2, 3, 4])),
                "coordinationProtocol": pick(["fipaAcl", "mcp", "a2a", "opcUa", "custom"], [5, 40, 20, 20, 35], k=random.choice([1, 2])),
                "orchestration": w(["centralOrchestrator", "peerToPeer", "market", "humanSupervisor"], [50, 15, 10, 25]),
            })
        if "physicalAi" in ai_keys:
            emb = "humanoid" if "humanoid" in t else "amr" if re.search(r"amr|mobile robot|forklift|truck", t) else "drone" if "drone" in t else "cobot" if "cobot" in t else "robotArm" if re.search(r"robot|weld|disassembl|pick", t) else w(["robotArm", "fixedCell", "cnc", "amr"], [40, 30, 15, 15])
            rec.update({
                "embodiment": [emb],
                "physicalTask": pick(["pickPlace", "machining", "inspection", "materialHandling", "welding", "finishing"], [30, 10, 20 if "inspect" in t else 5, 30, 15 if "weld" in t else 3, 5], k=random.choice([1, 2])),
                "sensingModalities": pick(["vision", "forceTorque", "tactile", "lidar", "audio", "proprioception"], [40, 25, 8, 20 if emb in ("amr", "drone") else 5, 5, 15], k=random.choice([2, 3])),
                "controlApproach": pick(["classical", "rlPolicy", "imitation", "vla", "motionPlanning"], [30, 20, 15 if "demonstration" not in t else 60, 15 if emb == "humanoid" else 5, 30], k=random.choice([1, 2])),
                "deriskMethod": pick(["syntheticData", "virtualCommissioning", "vvuq", "rareEventTesting", "humanOverride", "explainability", "oodFiltering", "adversarialTraining"], [20, 25, 15, 20, 30, 10, 15, 5], k=random.choice([2, 3])),
                "humanProximity": w(["caged", "sharedWorkspace", "mobileAmongPeople"], [30, 40, 30]) if emb not in ("amr", "drone", "humanoid") else w(["mobileAmongPeople", "sharedWorkspace"], [70, 30]),
                "functionalSafetyStandards": pick(["iso10218", "isoTs15066", "iec61508", "iso13849", "iso12100", "noneYet"], [35, 30 if emb == "cobot" else 15, 15, 25, 20, 10 if maturity != "conceptRd" else 35], k=random.choice([1, 2])),
            })
            if "noneYet" in rec["functionalSafetyStandards"]: rec["functionalSafetyStandards"] = ["noneYet"]
        lessons = random.random() < 0.75
        if lessons:
            rec.update({
                "trustFactor": w(["accuracy", "explainability", "humanOversight", "traceability", "safetyAssurances", "regulatoryCompliance", "roi"], [25, 20, 20, 10, 10 if safety == "no" else 20, 5 if regulated == "no" else 15, 15]),
                "transferability": w(["high", "medium", "low"], [40, 42, 18]),
            })
        drafting = random.random() < 0.4
        if drafting:
            rec.update({"rdNeeded": w(["yes", "no", "maybe"], [45, 25, 30]), "gapTimeframe": w(["near", "mid", "long"], [55, 35, 10])})

        text = ["summary", "manufacturingTask", "narrative", "intendedOutcome", "actualOutcome", "overrideAuthority", "riskMitigation", "standardsShortfall", "gapDetail", "dataModalityVolume", "latencyRequirement"]
        if regulated == "yes": text.append("regulatoryFramework")
        if training == "yes": text.append("trainingBasis")
        if twin == "yes": text.append("digitalTwinDescription")
        if "foundationModel" in ai_keys: text.append("foundationModelUsed")
        if random.random() < 0.6: text.append("openSourceTools")
        if random.random() < 0.3 and standards != ["none"]: text.append("standardVersions")
        if "agenticAi" in ai_keys: text += ["agentRoles", "humanOversight", "agentGuardrails"]
        if lessons:
            text += ["keyLessons", "informalPractices"]
            if outcome in ("unsuccessful", "partialSuccess", "inconclusive"): text.append("failureRootCause")
        if drafting:
            text += ["gapTitle", "publishedStandards", "inDevelopmentStandards", "recommendation", "currentAlternative", "addressingOrganizations"]
            if rec["rdNeeded"] in ("yes", "maybe"): text.append("rdDetail")
        rec["roadmapNoteRows"] = roadmap_note_rows
        rec["textFields"] = text
        records.append(rec)
    return records


def report(records):
    def count(field, sub=None):
        c = Counter()
        for r in records:
            v = r.get(field)
            if v is None or v == "": continue
            if sub == "benefit": v = v["selected"]
            if sub == "roadmap": v = [f"{k}:{t}" for k, t in v["timeframe"].items()]
            for x in (v if isinstance(v, list) else [v]): c[x] += 1
        return dict(sorted(c.items(), key=lambda kv: -kv[1]))
    for f in ["processType", "businessSector", "subDomain", "isa95Level", "aiTechnologyType", "maturity", "outcomeClassification", "interactionModel", "taskSpecificMlTypes", "foundationModelTypes", "knowledgePhysicsTypes", "standardsUsed", "gapCategories", "criticalGap", "priorityOpportunity", "embodiment", "masArchitecture", "trustFactor"]:
        print(f"{f}: {count(f)}")
    print("quantifiedBenefit:", count("quantifiedBenefit", "benefit"))
    print("text fields per record: min", min(len(r["textFields"]) for r in records), "max", max(len(r["textFields"]) for r in records))


if __name__ == "__main__":
    recs = build()
    (OUT / "skeleton.json").write_text(json.dumps(recs, indent=1), encoding="utf-8")
    for b in range(0, 200, 25):
        (OUT / f"batch-{b // 25 + 1}.skeleton.json").write_text(json.dumps(recs[b:b + 25], indent=1), encoding="utf-8")
    report(recs)
    print(f"wrote {len(recs)} records to {OUT}")
