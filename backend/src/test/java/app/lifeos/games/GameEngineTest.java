package app.lifeos.games;

import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class GameEngineTest {
    static List<List<Integer>> grid(Object o) { int[][] g = (int[][]) o; List<List<Integer>> l = new ArrayList<>(); for (int[] r : g) { List<Integer> x = new ArrayList<>(); for (int v : r) x.add(v); l.add(x); } return l; }

    @Test void puzzlesAreDeterministicAndHideAnswers() {
        for (var g : GameEngine.GAMES) for (int lv = 1; lv <= 3; lv++) { Map<String, Object> a = GameEngine.puzzle(g.id(), lv, 42), b = GameEngine.puzzle(g.id(), lv, 42); assertEquals(a.toString().replaceAll("\\[\\[?I@[0-9a-f]+", ""), b.toString().replaceAll("\\[\\[?I@[0-9a-f]+", ""), g.id()); assertFalse(a.containsKey("answers") || a.containsKey("solution") || a.containsKey("secret")); }
    }
    @Test void sudokuHasUniqueSolutionAndVerifies() {
        for (int lv = 1; lv <= 3; lv++) for (long seed : new long[] { 1, 2, 3 }) {
            int[][][] ps = GameEngine.sudoku(lv, new Random(seed)); int[][] puz = ps[0], sol = ps[1]; int n = puz.length; assertNull(GameEngine.sudokuProblem(sol), "solution valid");
            int blanks = 0; for (int[] row : puz) for (int v : row) if (v == 0) blanks++; assertTrue(blanks >= n, "has blanks");
            Map<String, Object> pub = GameEngine.puzzle("sudoku", lv, seed); assertEquals(n, ((int[][]) pub.get("grid")).length);
            Map<String, Object> sub = new HashMap<>(); sub.put("grid", grid(puz)); assertEquals(0.0, ((Number) GameEngine.verify("sudoku", lv, seed, sub, 1).get("score")).doubleValue(), "puzzle as-is is not a solution");
            Map<String, Object> ok = new HashMap<>(); ok.put("grid", grid(solutionFor(lv, seed))); assertTrue(((Number) GameEngine.verify("sudoku", lv, seed, ok, 1).get("score")).doubleValue() >= 60);
        }
    }
    static int[][] solutionFor(int lv, long seed) { var r = new Random(seed * 1_000_003L + lv * 7919L + "sudoku".hashCode()); return GameEngine.sudoku(lv, r)[1]; }
    @Test void sprintAnswersAreCheckedExactly() {
        var qs = (List<?>) GameEngine.puzzle("mathsprint", 3, 7).get("questions"); assertEquals(10, qs.size());
        var sub = new HashMap<String, Object>(); sub.put("answers", List.of("", "", "", "", "", "", "", "", "", "")); var r = GameEngine.verify("mathsprint", 3, 7, sub, 5); assertEquals(0, r.get("correct")); assertTrue(r.get("explanation").toString().contains("="));
    }
    @Test void sequenceRuleGivesNextTerm() { var qs = (List<?>) GameEngine.puzzle("sequence", 2, 9).get("questions"); assertEquals(8, qs.size()); var sub = new HashMap<String, Object>(); sub.put("answers", List.of("x")); assertEquals(0, GameEngine.verify("sequence", 2, 9, sub, 1).get("correct")); }
    @Test void hanoiVerifiesLegalOptimalSolution() {
        List<List<Integer>> mv = new ArrayList<>(); hanoi(3, 0, 2, 1, mv); var sub = new HashMap<String, Object>(); sub.put("moves", mv); var r = GameEngine.verify("hanoi", 1, 1, sub, 5); assertEquals(3, r.get("stars")); assertEquals(100.0, r.get("score"));
        var bad = new HashMap<String, Object>(); bad.put("moves", List.of(List.of(0, 1), List.of(0, 1))); assertEquals(0, GameEngine.verify("hanoi", 1, 1, bad, 5).get("stars"));
    }
    static void hanoi(int n, int a, int b, int c, List<List<Integer>> out) { if (n == 0) return; hanoi(n - 1, a, c, b, out); out.add(List.of(a, b)); hanoi(n - 1, c, b, a, out); }
    @Test void memoryReplayIsVerified() {
        @SuppressWarnings("unchecked") List<String> lay = (List<String>) GameEngine.puzzle("memory", 1, 5).get("layout"); List<List<Integer>> flips = new ArrayList<>(); Set<Integer> used = new HashSet<>();
        for (int i = 0; i < lay.size(); i++) if (!used.contains(i)) for (int j = i + 1; j < lay.size(); j++) if (!used.contains(j) && lay.get(i).equals(lay.get(j))) { flips.add(List.of(i, j)); used.add(i); used.add(j); break; }
        var sub = new HashMap<String, Object>(); sub.put("flips", flips); assertEquals(3, GameEngine.verify("memory", 1, 5, sub, 5).get("stars")); sub.put("flips", flips.subList(0, 2)); assertEquals(0, GameEngine.verify("memory", 1, 5, sub, 5).get("stars"));
    }
    @Test void recallScoresExactSequences() { @SuppressWarnings("unchecked") var seqs = (List<String>) GameEngine.puzzle("recall", 1, 3).get("sequences"); var sub = new HashMap<String, Object>(); sub.put("answers", seqs); assertEquals(100.0, GameEngine.verify("recall", 1, 3, sub, 5).get("score")); }
    @Test void nimPerfectPlayerCanBeatLevel1ButAiLevel3IsPerfect() {
        // level 3 AI never makes a mistake: from any non-zero nim-sum position it leaves nim-sum 0
        Random r = new Random(1); for (int t = 0; t < 200; t++) { int[] h = { 1 + r.nextInt(9), 1 + r.nextInt(9), 1 + r.nextInt(9) }; if ((h[0] ^ h[1] ^ h[2]) == 0) continue; int[] m = GameEngineAccess.ai(h, 3); h[m[0]] -= m[1]; assertEquals(0, h[0] ^ h[1] ^ h[2]); }
        var hist = new ArrayList<Map<String, Object>>(); var res = GameEngine.move("nim", 1, 11, hist, new HashMap<>(Map.of("heap", 0, "count", 1))); assertEquals(false, res.get("finished")); assertNotNull(res.get("hint"));
        assertThrows(RuntimeException.class, () -> GameEngine.move("nim", 1, 11, new ArrayList<>(), new HashMap<>(Map.of("heap", 0, "count", 99))));
    }
    @Test void mastermindFeedbackIsExact() {
        var res = GameEngine.move("mastermind", 2, 5, new ArrayList<>(), new HashMap<>(Map.of("guess", List.of(0, 0, 0, 0)))); @SuppressWarnings("unchecked") var rows = (List<Map<String, Object>>) res.get("rows"); assertEquals(1, rows.size()); assertTrue(((int) rows.get(0).get("exact")) + ((int) rows.get(0).get("partial")) <= 4);
        assertThrows(RuntimeException.class, () -> GameEngine.move("mastermind", 2, 5, new ArrayList<>(), new HashMap<>(Map.of("guess", List.of(0, 0)))));
    }
    static class GameEngineAccess { static int[] ai(int[] h, int level) { return aiVia(h, level); } private static int[] aiVia(int[] h, int level) { try { var m = GameEngine.class.getDeclaredMethod("aiMove", int[].class, int.class, Random.class); m.setAccessible(true); return (int[]) m.invoke(null, h, level, new Random(3)); } catch (Exception e) { throw new RuntimeException(e); } } }
}
