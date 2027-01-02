// Colleges with a real route abroad during the degree, from their own sites (src/data/abroad.json, each with its page).
// degree: part of the degree, or a master's after it, at a university abroad. semester: a term or two there.
import raw from '../data/abroad.json';
import { sectionPage } from './sections';

export interface AbroadRoute { k: 'degree' | 'semester'; /** In a few words, said about the college. */ t: string; src: string }
const ROUTES = raw.routes as unknown as Record<string, AbroadRoute>;
export const abroadRoute = (id: number): AbroadRoute | null => ROUTES[sectionPage(id)] ?? null;
/** The goals that mean going abroad, by stream: an MS, an LLM, or practising there. */
export const ABROAD_GOALS = ['ms', 'abroad', 'llm'];
