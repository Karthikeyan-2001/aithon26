// Generates the synthetic demo records (PLAN.md §9) as PDFs in seed/documents/.
// All names, providers and numbers are fictional. Every page is watermarked SYNTHETIC – DEMO.
// Usage: node scripts/make-synthetic-pdfs.mjs
// Needs Google Chrome or Microsoft Edge installed (headless print to PDF).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OUT_DIR = resolve("seed/documents");
const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

const PATIENT = { name: "Rajan K.", age: 64, sex: "Male", uhid: "DEMO-0042", phone: "98XXX XXX00" };

const css = `
  @page { size: A4; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10.5pt; color: #111; margin: 0; }
  .wm { position: fixed; top: 42%; left: -5%; width: 110%; text-align: center; transform: rotate(-30deg);
        font-size: 64pt; font-weight: 700; color: rgba(200, 0, 0, 0.09); z-index: 0; letter-spacing: 4px; }
  .foot { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 7.5pt; color: #777; }
  header { display: flex; justify-content: space-between; align-items: flex-end;
           border-bottom: 2.5px solid var(--brand); padding-bottom: 6px; margin-bottom: 8px; }
  header .name { font-size: 17pt; font-weight: 700; color: var(--brand); }
  header .sub { font-size: 8.5pt; color: #444; }
  header .right { text-align: right; font-size: 8.5pt; color: #444; }
  h2 { font-size: 12.5pt; text-align: center; margin: 6px 0 8px; letter-spacing: 1px; text-transform: uppercase; }
  h3 { font-size: 10.5pt; margin: 10px 0 4px; color: var(--brand); border-bottom: 1px solid #ccc; padding-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; }
  .info td { padding: 2px 4px; vertical-align: top; }
  .info td.k { color: #555; width: 18%; }
  .grid th, .grid td { border: 1px solid #bbb; padding: 4px 6px; text-align: left; }
  .grid th { background: #f1f1f1; font-size: 9.5pt; }
  .flag { font-weight: 700; }
  ol, ul { margin: 2px 0 2px 18px; padding: 0; }
  li { margin: 1px 0; }
  .sign { margin-top: 26px; display: flex; justify-content: space-between; font-size: 9.5pt; }
  .sign div { text-align: center; }
  .sign .line { border-top: 1px solid #444; margin-top: 30px; padding-top: 2px; min-width: 170px; }
  .pb { page-break-before: always; }
  .end { text-align: center; color: #555; font-size: 9pt; margin-top: 12px; }
  .content { position: relative; z-index: 1; }
`;

function page(title, brand, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>:root{--brand:${brand}}${css}</style></head><body>
<div class="wm">SYNTHETIC – DEMO</div>
<div class="foot">Synthetic record created for the AITHON '26 demo. Not a real patient, provider or result.</div>
<div class="content">${body}</div></body></html>`;
}

// ---------- Arul Multispeciality Hospital (fictional) ----------
const arulHeader = (right) => `
<header>
  <div><div class="name">Arul Multispeciality Hospital</div>
  <div class="sub">No. 12, Demo Street, Coimbatore 641 000 · Ph: 0422-XXX XXXX · (fictional)</div></div>
  <div class="right">${right}</div>
</header>`;

const dischargeSummary = page("Discharge Summary", "#0b5394", `
${arulHeader("Department of General Medicine<br>Neurology consultation")}
<h2>Discharge Summary</h2>
<table class="info">
  <tr><td class="k">Patient name</td><td><b>${PATIENT.name}</b></td><td class="k">UHID</td><td>${PATIENT.uhid}</td></tr>
  <tr><td class="k">Age / Sex</td><td>${PATIENT.age} years / ${PATIENT.sex}</td><td class="k">IP No.</td><td>DEMO-IP-2406-118</td></tr>
  <tr><td class="k">Date of admission</td><td>06/06/2026</td><td class="k">Date of discharge</td><td>10/06/2026</td></tr>
  <tr><td class="k">Consultant</td><td>Dr. A. Venkatesh, MD (Gen. Medicine)</td><td class="k">Neurology opinion</td><td>Dr. M. Farook, DM (Neurology)</td></tr>
</table>

<h3>Final diagnosis</h3>
<ol>
  <li>Acute ischaemic stroke – left MCA territory (right-sided weakness, slurred speech)</li>
  <li>Systemic hypertension</li>
  <li>Type 2 diabetes mellitus</li>
  <li>Dyslipidaemia</li>
</ol>

<h3>Known allergy</h3>
<p><b>Sulfa drugs</b> – skin rash (as reported by family).</p>

<h3>Presenting complaints</h3>
<p>Sudden onset weakness of right upper and lower limb and slurred speech of 3 hours duration.
Known hypertensive and diabetic for 8 years, on Tab. Amlodipine 5 mg and Tab. Glimepiride 2 mg.</p>

<h3>Course in hospital</h3>
<p>BP at admission 178/102 mmHg. CT brain: no haemorrhage. MRI brain: acute infarct in left MCA territory.
Managed conservatively with antiplatelet, statin and antihypertensives. Physiotherapy started on day 2.
On 07/06/2026 patient had an episode of <b>hypoglycaemia (CBG 54 mg/dL)</b> while on Tab. Glimepiride;
<b>Glimepiride was stopped</b> and Tab. Metformin was started. Sugars remained stable thereafter.
At discharge: power right upper limb 4/5, right lower limb 4/5, mild dysarthria, walking with support.</p>

<h3>Key investigations (07/06/2026)</h3>
<p>HbA1c 8.4 % · LDL cholesterol 142 mg/dL · Serum creatinine 1.1 mg/dL · Fasting blood sugar 186 mg/dL.
Full report attached separately.</p>

<div class="pb"></div>
${arulHeader(`Discharge Summary (contd.)<br>${PATIENT.name} · ${PATIENT.uhid}`)}

<h3>Medications on discharge</h3>
<table class="grid">
  <tr><th>#</th><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Instructions</th></tr>
  <tr><td>1</td><td>Tab. Aspirin</td><td>75 mg</td><td>0-1-0</td><td>After lunch, continue</td></tr>
  <tr><td>2</td><td>Tab. Atorvastatin</td><td>40 mg</td><td>0-0-1</td><td>At night, continue</td></tr>
  <tr><td>3</td><td>Tab. Amlodipine</td><td>5 mg</td><td>1-0-0</td><td>Morning, continue</td></tr>
  <tr><td>4</td><td>Tab. Metformin</td><td>500 mg</td><td>1-0-1</td><td>After food (newly started)</td></tr>
</table>

<h3>Medicines stopped</h3>
<table class="grid">
  <tr><th style="width:24%">Medicine</th><th style="width:10%">Dose</th><th>Reason</th></tr>
  <tr><td>Tab. Glimepiride</td><td>2 mg</td><td>Stopped on 07/06/2026 – hypoglycaemia episode (CBG 54 mg/dL). Not to be restarted without physician review.</td></tr>
</table>

<h3>Advice on discharge</h3>
<ul>
  <li>Diabetic diet, low salt diet.</li>
  <li>Daily physiotherapy; walk with support; fall precautions at home.</li>
  <li>Check blood pressure and blood sugar at home and maintain a record.</li>
  <li>Report immediately if new weakness, difficulty speaking, or drowsiness.</li>
</ul>

<h3>Follow-up</h3>
<ul>
  <li>Review in General Medicine OPD after 3 months with reports.</li>
  <li><b>Neurology review after 3 months.</b></li>
  <li>Repeat HbA1c, lipid profile and serum creatinine before review.</li>
</ul>

<div class="sign">
  <div><div class="line">Dr. A. Venkatesh, MD<br>Consultant, General Medicine</div></div>
  <div><div class="line">Dr. M. Farook, DM<br>Neurology</div></div>
</div>
`);

// ---------- Lab report template ----------
function labReport({ lab, brand, address, refBy, sampleId, collected, reported, sections, pathologist }) {
  const rows = sections
    .map(
      ([title, tests]) => `
      <tr><th colspan="4" style="background:#e9eef5">${title}</th></tr>
      ${tests
        .map(
          ([name, result, unit, range, flag]) => `
        <tr><td>${name}</td><td class="${flag ? "flag" : ""}">${result}${flag ? ` <span class="flag">${flag}</span>` : ""}</td><td>${unit}</td><td>${range}</td></tr>`,
        )
        .join("")}`,
    )
    .join("");
  return page(`${lab} report`, brand, `
<header>
  <div><div class="name">${lab}</div><div class="sub">${address}</div></div>
  <div class="right">Laboratory Report</div>
</header>
<table class="info">
  <tr><td class="k">Patient</td><td><b>${PATIENT.name}</b></td><td class="k">Sample ID</td><td>${sampleId}</td></tr>
  <tr><td class="k">Age / Sex</td><td>${PATIENT.age} Y / ${PATIENT.sex}</td><td class="k">Collected</td><td>${collected}</td></tr>
  <tr><td class="k">Referred by</td><td>${refBy}</td><td class="k">Reported</td><td>${reported}</td></tr>
</table>
<h2 style="margin-top:12px">Test Report</h2>
<table class="grid">
  <tr><th style="width:38%">Test</th><th style="width:16%">Result</th><th style="width:14%">Units</th><th>Biological reference interval</th></tr>
  ${rows}
</table>
<p style="font-size:8.5pt;color:#555;margin-top:6px">H = above reference interval · L = below reference interval</p>
<div class="end">*** End of report ***</div>
<div class="sign"><div></div><div><div class="line">${pathologist}</div></div></div>
`);
}

const inpatientLabs = labReport({
  lab: "Arul Multispeciality Hospital – Laboratory",
  brand: "#0b5394",
  address: "No. 12, Demo Street, Coimbatore 641 000 · In-patient sample (fictional)",
  refBy: "Dr. A. Venkatesh (IP No. DEMO-IP-2406-118)",
  sampleId: "AMH-L-2606-0771",
  collected: "07/06/2026 06:30",
  reported: "07/06/2026 13:10",
  pathologist: "Dr. R. Meena, MD (Pathology)",
  sections: [
    ["Haematology", [
      ["Haemoglobin", "13.2", "g/dL", "13.0 – 17.0", ""],
      ["Total WBC count", "8,400", "cells/µL", "4,000 – 11,000", ""],
      ["Platelet count", "2.4", "lakh/µL", "1.5 – 4.1", ""],
    ]],
    ["Diabetes", [
      ["Fasting blood sugar", "186", "mg/dL", "70 – 100", "H"],
      ["Post-prandial blood sugar", "248", "mg/dL", "< 140", "H"],
      ["HbA1c", "8.4", "%", "< 5.7 (non-diabetic)", "H"],
    ]],
    ["Lipid profile", [
      ["Total cholesterol", "218", "mg/dL", "< 200", "H"],
      ["LDL cholesterol", "142", "mg/dL", "< 100", "H"],
      ["HDL cholesterol", "38", "mg/dL", "> 40", "L"],
      ["Triglycerides", "190", "mg/dL", "< 150", "H"],
    ]],
    ["Renal function & electrolytes", [
      ["Serum creatinine", "1.1", "mg/dL", "0.7 – 1.2", ""],
      ["Blood urea", "32", "mg/dL", "15 – 40", ""],
      ["Sodium", "138", "mmol/L", "135 – 145", ""],
      ["Potassium", "4.2", "mmol/L", "3.5 – 5.1", ""],
    ]],
  ],
});

const nila = {
  lab: "Nila Diagnostics",
  brand: "#38761d",
  address: "Demo Road, Coimbatore 641 000 · Ph: 0422-XXX XXXX · (fictional)",
  pathologist: "Dr. N. Lakshmi, MD (Pathology)",
};

const labV2 = labReport({
  ...nila,
  refBy: "Dr. S. Priya, MBBS",
  sampleId: "ND-260702-0193",
  collected: "02/07/2026 07:45",
  reported: "02/07/2026 16:20",
  sections: [
    ["Diabetes", [
      ["Fasting blood sugar", "158", "mg/dL", "70 – 100", "H"],
      ["Post-prandial blood sugar", "224", "mg/dL", "< 140", "H"],
      ["HbA1c", "8.1", "%", "< 5.7 (non-diabetic)", "H"],
    ]],
    ["Lipid profile", [
      ["Total cholesterol", "186", "mg/dL", "< 200", ""],
      ["LDL cholesterol", "112", "mg/dL", "< 100", "H"],
      ["HDL cholesterol", "40", "mg/dL", "> 40", ""],
      ["Triglycerides", "170", "mg/dL", "< 150", "H"],
    ]],
    ["Renal function", [
      ["Serum creatinine", "1.2", "mg/dL", "0.7 – 1.2", ""],
    ]],
  ],
});

const labV5 = labReport({
  ...nila,
  refBy: "Dr. S. Priya, MBBS",
  sampleId: "ND-261015-0412",
  collected: "15/10/2026 08:05",
  reported: "15/10/2026 17:40",
  sections: [
    ["Diabetes", [
      ["Fasting blood sugar", "142", "mg/dL", "70 – 100", "H"],
      ["Post-prandial blood sugar", "196", "mg/dL", "< 140", "H"],
      ["HbA1c", "7.4", "%", "< 5.7 (non-diabetic)", "H"],
    ]],
    ["Lipid profile", [
      ["Total cholesterol", "160", "mg/dL", "< 200", ""],
      ["LDL cholesterol", "96", "mg/dL", "< 100", ""],
      ["HDL cholesterol", "42", "mg/dL", "> 40", ""],
      ["Triglycerides", "150", "mg/dL", "< 150", ""],
    ]],
    ["Renal function", [
      ["Serum creatinine", "1.3", "mg/dL", "0.7 – 1.2", "H"],
    ]],
  ],
});

const DOCS = {
  "v1-discharge-summary": dischargeSummary,
  "v1-inpatient-labs": inpatientLabs,
  "v2-lab-report": labV2,
  "v5-lab-report": labV5,
};

const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) {
  console.error("Chrome or Edge not found. Install one, or edit BROWSERS in this script.");
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });
const tmp = join(tmpdir(), `synthetic-docs-${process.pid}`);
mkdirSync(tmp, { recursive: true });

for (const [name, html] of Object.entries(DOCS)) {
  const htmlPath = join(tmp, `${name}.html`);
  const pdfPath = join(OUT_DIR, `${name}.pdf`);
  writeFileSync(htmlPath, html, "utf8");
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    `--user-data-dir=${join(tmp, "profile")}`,
    `--print-to-pdf=${pdfPath}`,
    pathToFileURL(htmlPath).href,
  ], { stdio: "ignore" });
  console.log(`wrote ${pdfPath}`);
}
rmSync(tmp, { recursive: true, force: true });
