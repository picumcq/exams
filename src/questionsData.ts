import type { Question } from "@/types/question";

let cache: Question[] = [];
let loaded = false;

export const getAllQuestions = (): Question[] => cache;
export const questionsIsLoaded = (): boolean => loaded;

export async function loadAllQuestions(): Promise<void> {
  if (loaded) return;
  const mod = await import("@/data/questions");
  cache = mod.questions as unknown as Question[];
  loaded = true;
}
