// DEMONSTRATION DATA. These records are illustrative samples written for this demo.
// Titles, authors, journals, DOIs and citation counts do NOT refer to real publications.
// They are copied into the library as ordinary (editable, deletable) records flagged `demo: true`.
import { COLORS } from '../lib/papers.js';

export const CLUSTERS = {
  sage: { label: 'Learning design', color: '#3f6b52' },
  clay: { label: 'Student experience', color: '#c4683f' },
  blue: { label: 'Digital contexts', color: '#4f7686' },
  gold: { label: 'Wellbeing & pressure', color: '#b08a2e' },
  lavender: { label: 'Metacognition', color: '#7d6b94' },
};
export { COLORS };

const S = [
  [1, 'The hidden architecture of collaborative learning', ['M. Chen', 'A. Rivera', 'S. Patel'], 2024, 'Journal of Learning Sciences', 'Collaborative learning', 128, 'sage', ['Peer learning', 'Digital education'], [2, 3, 6], 'A longitudinal study of how peer interaction patterns shape knowledge construction in digitally mediated classrooms. The findings suggest that the quality of shared reasoning matters more than group size.'],
  [2, 'Cognitive load in self-directed online environments', ['L. Okafor', 'J. Kim'], 2023, 'Computers & Education', 'Cognitive load', 94, 'clay', ['Self-directed learning', 'Cognition'], [4], 'Examines how learners allocate attention and manage intrinsic cognitive load when navigating open-ended online coursework, with implications for scaffolding independent study.'],
  [3, 'Beyond screen time: measuring meaningful digital engagement', ['R. Williams', 'N. Das'], 2025, 'Learning, Media and Technology', 'Digital engagement', 67, 'blue', ['Digital education', 'Measurement'], [2, 5], 'Proposes a multidimensional framework for understanding digital engagement that distinguishes passive exposure from purposeful participation and reflective use.'],
  [4, 'Academic pressure and student wellbeing: a systems view', ['E. Santos', 'P. Müller', 'H. Lee'], 2022, 'Educational Review', 'Student wellbeing', 211, 'gold', ['Wellbeing', 'Academic workload'], [6], 'Maps the institutional and interpersonal factors that contribute to academic pressure, arguing for interventions that address workload design alongside individual coping strategies.'],
  [5, 'Metacognitive prompts for deeper independent study', ['A. Ibrahim', 'T. Foster'], 2024, 'Instructional Science', 'Metacognition', 53, 'lavender', ['Self-directed learning', 'Metacognition'], [2, 6], 'Tests brief reflective prompts across independent study sessions and finds that structured self-questioning can improve transfer when prompts are timed to moments of uncertainty.'],
  [6, 'When feedback travels: peer networks and knowledge retention', ['C. Park', 'D. Osei'], 2021, 'Higher Education Research', 'Collaborative learning', 176, 'sage', ['Peer learning', 'Feedback'], [], 'Uses social network analysis to explore how feedback moves through student groups and how network position relates to durable learning outcomes.'],
];
const did = (n) => `demo-${n}`;
export const demoCollections = [
  { id: 'demo-col-peer', name: 'Peer learning & feedback', note: 'How students learn from and with one another.', demo: true },
  { id: 'demo-col-self', name: 'Self-directed study', note: 'Attention, reflection and independent work.', demo: true },
  { id: 'demo-col-wellbeing', name: 'Pressure & wellbeing', note: 'Workload, institutions and student health.', demo: true },
];
const colOf = { 1: ['demo-col-peer'], 6: ['demo-col-peer'], 2: ['demo-col-self'], 5: ['demo-col-self'], 4: ['demo-col-wellbeing'] };
const t0 = Date.parse('2026-01-01T00:00:00Z');

export function makeDemoPapers() {
  return S.map(([n, title, authors, year, journal, topic, citations, color, keywords, cites, abstract], i) => ({
    id: did(n), origin: 'demo', demo: true, title, authors, year, journal, publisher: '', doi: '', abstract, keywords, topic, color, url: '', citations, citationInfo: null,
    references: { dois: [], openalexIds: [], source: null }, externalIds: { openalex: null }, source: null, notes: '', tags: [], status: 'none', saved: n === 1 || n === 4,
    collectionIds: colOf[n] || [], cites: cites.map(did), addedAt: new Date(t0 - i * 3600e3).toISOString(), updatedAt: new Date(t0).toISOString(),
  }));
}
