import type { Question } from "@/types/question";
import raw from "./exams.json";
export const questions = raw as unknown as Question[];
