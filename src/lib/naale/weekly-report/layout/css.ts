/** Print CSS for the report. Colours are the template's (read from its PDF). Logical properties so the Hebrew (RTL) version mirrors on its own. */
export const PRINT_CSS = `
@page { size: A4; margin: 14mm 14mm 18mm; }
:root { --navy:#1e3a5f; --line:#e2e8f0; --card:#f8fafc; --border:#cbd5e1; --hi:#eff6ff; --ink:#1e293b; --zebra:#f1f5f9; --muted:#64748b; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: 'Heebo', Arial, Helvetica, sans-serif; color: var(--ink); font-size: 9pt; line-height: 1.35; }
h1 { color: var(--navy); font-size: 17pt; margin: 0 0 2mm; }
h2 { color: var(--navy); font-size: 11pt; margin: 5mm 0 1.5mm; break-after: avoid; }
.eyebrow { color: #2563eb; font-weight: 700; font-size: 8pt; letter-spacing: .05em; margin-bottom: 1mm; }
header { border-bottom: 2px solid var(--navy); padding-bottom: 2mm; margin-bottom: 4mm; }
.sub { color: var(--muted); font-size: 8pt; margin: 0 0 2mm; }
ul { margin: 0; padding-inline-start: 5mm; } li { margin-bottom: 1.2mm; }
.box { background: var(--card); border-inline-start: 3px solid var(--navy); padding: 3mm 4mm; }
.box h2 { margin-top: 0; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; break-inside: avoid; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: var(--navy); color: #fff; font-weight: 700; text-align: start; padding-block: 3px; padding-inline: 5px; }
td { border-bottom: 1px solid var(--line); padding-block: 2.5px; padding-inline: 5px; }
tbody tr:nth-child(even) { background: var(--zebra); }
th.n, td.n { text-align: center; }
table.ov th:first-child, table.depth th:first-child { width: 24%; }
tr.total td { font-weight: 700; border-top: 2px solid var(--navy); }
.group { break-before: page; }
.status { margin: 0 0 3mm; font-size: 10pt; }
.badge { display: inline-block; padding: 1px 8px; border-radius: 9px; font-weight: 700; font-size: 8pt; }
.badge.active { background: #dcfce7; color: #14532d; } .badge.quiet { background: #fef3c7; color: #78350f; }
.kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 2mm; margin-bottom: 2mm; }
.kpi { background: var(--card); border: 1px solid var(--border); padding: 2mm; text-align: center; break-inside: avoid; }
.kpi .l { font-size: 7.5pt; color: var(--muted); } .kpi .v { font-size: 17pt; font-weight: 700; color: var(--navy); line-height: 1.15; } .kpi .s { font-size: 7.5pt; color: var(--muted); min-height: 3.5mm; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; align-items: start; }
.chart { width: 100%; height: auto; display: block; }
.chart .grid { stroke: var(--line); stroke-width: 1; } .chart .axis, .chart .wk { fill: var(--muted); font-size: 7.5px; } .chart .val { fill: var(--ink); font-size: 8px; }
.chart .act { fill: var(--navy); font-size: 8.5px; font-weight: 700; }
.chart .bar { fill: var(--navy); } .chart .bar.current { fill: #9db4d3; }
.foot { color: var(--muted); font-size: 7.5pt; margin: 1mm 0 0; }
`
