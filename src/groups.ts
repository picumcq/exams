import type { Question } from "@/types/question";
export interface ExamGroup {
  id: string; label: string; description: string; section: string;
  match: (q: Question) => boolean; subCategoryPrefix?: string;
}
const finals = [2026,2025,2024,2023,2022,2021,2020,2018,2017];
const promos = [2026,2025,2022,2021,2019,2018];
export const examGroups: ExamGroup[] = [
  { id: "master-2017-2026", label: "Master 2017–2026",
    description: "All old MCQs in one file — every repeat merged, asked once",
    section: "Master Collection",
    match: (q: Question) => q.category === "Master 2017–2026" },
  ...finals.map((y) => ({
    id: `final-${y}`, label: `PICU Final ${y}`,
    description: `Old final exam questions, as recalled (${y})`,
    section: "Final Exams",
    match: (q: Question) => q.category === `PICU Final ${y}`,
  })),
  ...promos.map((y) => ({
    id: `promotion-${y}`, label: `PICU Promotion ${y}`,
    description: `Old promotion exam questions, as recalled (${y})`,
    section: "Promotion Exams",
    match: (q: Question) => q.category === `PICU Promotion ${y}`,
  })),
  { id: "all-finals", label: "All Final Exams", description: "Every final exam year combined", section: "Collections",
    match: (q) => q.category.startsWith("PICU Final") },
  { id: "all-promos", label: "All Promotion Exams", description: "Every promotion exam year combined", section: "Collections",
    match: (q) => q.category.startsWith("PICU Promotion") },
  { id: "study-all", label: "Study Everything", description: "All old exam questions combined, year by year", section: "Collections",
    match: (q) => q.category !== "Master 2017–2026" },
];
