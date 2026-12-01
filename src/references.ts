/**
 * The papers cases are traced to.
 *
 * Every case names one of these in `ref` (where the problem appears), and may
 * name others in `formulation` (whose QUBO it follows or is compared with) and
 * `citedWorks` (the studies its paper cites for the problem). See `RefId` and
 * `Reference` in `types.ts` for what each field means.
 *
 * Facts are recorded, not recalled. Unless a `note` says otherwise (the two
 * Calude et al. papers, which were read directly), an entry
 * other than Glover et al. (2019) is transcribed from the bibliography of
 * Glover et al. (2019), arXiv:1811.11538v6 — the version every Glover section and
 * page number in this library refers to. A field that source does not give is
 * left empty; no DOI here comes from anywhere else. Where that bibliography has
 * an evident error, the entry says so rather than silently correcting it.
 *
 * Inclusion criterion 1 (`docs/COVERAGE.md`) asks that every case come from a
 * publicly verifiable paper. A paper listed here only as a `formulation` that
 * could not be checked (`relation: 'unchecked'`) is the exception, and its
 * entry says why it is listed.
 */

import type { RefId, Reference } from './types';

export const REFERENCES: Reference[] = [
  {
    id: 'glover2019',
    authors: ['Fred Glover', 'Gary Kochenberger', 'Yu Du'],
    label: 'Glover et al. (2019)',
    creditAuthors: 'Glover, Kochenberger & Du',
    year: 2019,
    title: 'Quantum Bridge Analytics I: A Tutorial on Formulating and Using QUBO Models',
    shortTitle: 'A Tutorial on Formulating and Using QUBO Models',
    venue: '4OR (2019)',
    arxiv: '1811.11538',
    url: 'https://arxiv.org/abs/1811.11538',
    peerReviewed: true,
    edition:
      'arXiv:1811.11538v6 (4 Nov 2019), 46 pages. Section and page numbers in this library are those of this PDF; the journal version is paginated differently.',
    note: 'The arXiv listing gives the shorter title. The arXiv-issued DOI 10.48550/arXiv.1811.11538 is not the journal DOI, which is not recorded here.',
  },
  {
    id: 'kochenbergerGlover2006',
    authors: ['G. Kochenberger', 'F. Glover'],
    label: 'Kochenberger & Glover (2006)',
    year: 2006,
    title: 'A Unified Framework for Modeling and Solving Combinatorial Optimization Problems: A Tutorial',
    venue:
      'In: Multiscale Optimization Methods and Applications (eds. W. Hager, S-J Huang, P. Pardalos, O. Prokopyev), Springer, pp. 101–124',
    peerReviewed: null,
    note: 'The source of the problem list in §1 of Glover et al. (2019). Its §5.1 and §5.2 are compared with `warehouse-location` and `constraint-satisfaction`.',
  },
  {
    id: 'lucas2014',
    authors: ['A. Lucas'],
    label: 'Lucas (2014)',
    year: 2014,
    title: 'Ising formulations of many NP problems',
    venue: 'Frontiers in Physics 2, 5 (2014)',
    doi: '10.3389/fphy.2014.00005',
    arxiv: '1302.5843',
    url: 'https://arxiv.org/abs/1302.5843',
    peerReviewed: true,
    edition: 'arXiv:1302.5843v3 (24 Jan 2014)',
    note: 'Title, venue and DOI from the arXiv listing (its journal reference and related DOI). Glover et al. print the venue as "Frontiers in Physics, vol. 5, no. arXiv:1302.5843, p. 2".',
  },
  {
    id: 'pakin2017',
    authors: ['S. Pakin'],
    label: 'Pakin (2017)',
    year: 2017,
    title: 'Navigating a Maze using a Quantum Annealer',
    venue: 'Proceedings of the Second International Workshop on Post Moores Era Supercomputing, pp. 30–36',
    peerReviewed: null,
  },
  {
    id: 'neukart2017',
    authors: ['F. Neukart', 'G. Compostella', 'C. Seidel', 'D. Dollen', 'S. Yarkoni', 'B. Parney'],
    label: 'Neukart et al. (2017)',
    year: 2017,
    title: 'Traffic flow optimization using a quantum annealer',
    arxiv: '1708.01625',
    url: 'https://arxiv.org/abs/1708.01625',
    peerReviewed: null,
    note: 'Cited as an arXiv preprint; a journal version, if any, is not recorded here.',
  },
  {
    id: 'mniszewski2016',
    authors: ['S. Mniszewski', 'C. Negre', 'H. Ushijima-Mwesigwa'],
    label: 'Mniszewski et al. (2016)',
    year: 2016,
    title: 'Graph Partitioning using the D-Wave for Electronic Structure Problems',
    venue: 'Technical report LA-UR-16-27873',
    peerReviewed: false,
  },
  {
    id: 'ushijimaMwesigwa2017',
    authors: ['H. Ushijima-Mwesigwa', 'C. F. A. Negre', 'S. M. Mniszewski'],
    label: 'Ushijima-Mwesigwa et al. (2017)',
    year: 2017,
    title: 'Graph Partitioning using Quantum Annealing on the D-Wave System',
    arxiv: '1705.03082',
    url: 'https://arxiv.org/abs/1705.03082',
    peerReviewed: null,
  },
  {
    id: 'mniszewski2018',
    authors: ['S. M. Mniszewski', 'C. F. A. Negre', 'H. Ushijima-Mwesigwa'],
    label: 'Mniszewski et al. (2018)',
    year: 2018,
    title: 'Graph Clustering Approaches using Near-term Quantum Computing',
    peerReviewed: false,
    note: 'A workshop presentation. Glover et al. cite "Negre et al. (2018, 2019)" on p.32; their bibliography has no Negre entry for 2018, and this one, with Negre as second author, is taken to be the one meant.',
  },
  {
    id: 'negre2019',
    authors: ['C. F. A. Negre', 'H. Ushijima-Mwesigwa', 'S. M. Mniszewski'],
    label: 'Negre et al. (2019)',
    year: 2019,
    title: 'Detecting Multiple Communities Using Quantum Annealing on the D-Wave System',
    arxiv: '1901.09756',
    url: 'https://arxiv.org/abs/1901.09756',
    peerReviewed: null,
  },
  {
    id: 'chapuis2018',
    authors: ['G. Chapuis', 'H. Djidjev', 'G. Hahn', 'G. Rizk'],
    label: 'Chapuis et al. (2018)',
    year: 2018,
    title: 'Finding Maximum Cliques on the D-Wave Quantum Annealer',
    venue: 'Journal of Signal Processing Systems (to be published, as cited)',
    doi: '10.1007/s11265-018-1357-8',
    peerReviewed: true,
    note: 'The DOI is the one printed in the bibliography of Glover et al. (2019).',
  },
  {
    id: 'lewis2005',
    authors: ['M. Lewis', 'B. Alidaee', 'G. Kochenberger'],
    label: 'Lewis et al. (2005)',
    year: 2005,
    title: 'Using xQx to Model and Solve the Uncapacitated Task Allocation Problem',
    venue: 'Operations Research Letters 33(2):176–182',
    peerReviewed: true,
  },
  {
    id: 'feld2018',
    authors: [
      'S. Feld',
      'C. Roch',
      'T. Gabor',
      'C. Seidel',
      'F. Neukart',
      'I. Galter',
      'W. Mauerer',
      'C. Linnhoff-Popien',
    ],
    label: 'Feld et al. (2018)',
    year: 2018,
    title: 'A Hybrid Solution Method for the Capacitated Vehicle Routing Problem Using a Quantum Annealer',
    arxiv: '1811.07403',
    url: 'https://arxiv.org/abs/1811.07403',
    peerReviewed: null,
  },
  {
    id: 'clark2019',
    authors: ['J. Clark', 'T. West', 'J. Zammit', 'X. Guo', 'L. Mason', 'D. Russell'],
    label: 'Clark et al. (2019)',
    year: 2019,
    title: 'Towards Real Time Multi-robot Routing using Quantum Computing Technologies',
    venue:
      'HPC Asia 2019: Proceedings of the International Conference on High Performance Computing in Asia-Pacific Region, pp. 111–119',
    peerReviewed: null,
  },
  {
    id: 'ohzeki2018',
    authors: ['M. Ohzeki', 'A. Miki', 'M. J. Miyama', 'M. Terabe'],
    label: 'Ohzeki et al. (2018)',
    year: 2018,
    title: 'Control of automated guided vehicles without collision by quantum annealer and digital devices',
    arxiv: '1812.01532',
    url: 'https://arxiv.org/abs/1812.01532',
    peerReviewed: null,
  },
  {
    id: 'elsokkary2017',
    authors: ['N. Elsokkary', 'F. S. Khan', 'T. S. Humble', 'D. L. Torre', 'J. Gottlieb'],
    label: 'Elsokkary et al. (2017)',
    year: 2017,
    title: "Financial Portfolio Management using D-Wave's Quantum Optimizer: The Case of Abu Dhabi Securities Exchange",
    venue: 'High Performance Extreme Computing Conference (HPEC 2017)',
    peerReviewed: null,
  },
  {
    id: 'kalra2018',
    authors: ['A. Kalra', 'F. Qureshi', 'M. Tisi'],
    label: 'Kalra et al. (2018)',
    year: 2018,
    title: 'Portfolio Asset Identification using Graph Algorithms on a Quantum Annealer',
    url: 'http://www.henryyuen.net/fall2018/projects/qfinance.pdf',
    peerReviewed: false,
    note: 'A course project report.',
  },
  {
    id: 'kochenbergerMa2019',
    authors: ['G. Kochenberger', 'M. Ma'],
    label: 'Kochenberger & Ma (2019)',
    year: 2019,
    title: 'Quantum Computing Applications of QUBO Models to Portfolio Optimization',
    venue: 'White paper, September 2019',
    peerReviewed: false,
    note: 'Not public. Listed only because `portfolio` records that its formulation could NOT be compared with the authors’ own; no case is traced to it.',
  },
  {
    id: 'calude2017',
    authors: ['Cristian S. Calude', 'Michael J. Dinneen', 'Richard Hua'],
    label: 'Calude et al. (2017)',
    creditAuthors: 'Calude, Dinneen & Hua',
    year: 2017,
    title: 'QUBO formulations for the graph isomorphism problem and related problems',
    venue: 'Theoretical Computer Science 701 (2017) 54–69',
    doi: '10.1016/j.tcs.2017.04.016',
    url: 'https://www.cs.auckland.ac.nz/~cristian/crispapers/QUBOGraphIso.pdf',
    licence:
      '© 2017 Elsevier B.V., all rights reserved (as printed on the article). Cited and re-derived here; no text is copied.',
    peerReviewed: true,
    edition:
      'The corrected proof posted at `url` (printed 14 June 2017), 16 pages numbered 1–16. Section and page numbers in this library are those of that PDF; the journal issue paginates the article 54–69.',
    note: 'Not from the Glover et al. bibliography. Authors, title, DOI and the 2017 date are printed on the article itself; volume and journal pages are from the Crossref record of the DOI. Peer review: the article prints its received, revised and accepted dates and thanks anonymous referees.',
  },
  {
    id: 'calude2020',
    authors: ['Cristian S. Calude', 'Michael J. Dinneen', 'Richard Hua'],
    label: 'Calude et al. (2020)',
    creditAuthors: 'Calude, Dinneen & Hua',
    year: 2020,
    title: 'Quantum solutions for densest k-subgraph problems',
    venue: 'Journal of Membrane Computing 2 (2020) 26–41',
    doi: '10.1007/s41965-019-00030-1',
    url: 'https://doi.org/10.1007/s41965-019-00030-1',
    licence:
      '© Springer Nature Singapore Pte Ltd. 2020 (as printed on the article). Cited and re-derived here; no text is copied.',
    peerReviewed: true,
    edition:
      'The publisher PDF of the article, 16 pages that carry no page numbers. Page numbers in this library count from its first page (1–16); the journal issue paginates the article 26–41.',
    note: 'Not from the Glover et al. bibliography. Authors, title, DOI, the 2020 copyright line and the received and accepted dates are printed on the article; volume, issue pages and the year of the issue are from the Crossref record of the DOI. The article is labelled a regular paper.',
  },
];

const BY_ID = new Map(REFERENCES.map((r) => [r.id, r]));

/** The reference with this id. Every `RefId` is in the table, which the harness checks. */
export function findReference(id: RefId): Reference {
  const r = BY_ID.get(id);
  if (!r) throw new Error(`unknown reference: ${id}`);
  return r;
}
