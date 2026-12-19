package app.lifeos.games;

import app.lifeos.learning.MathEval;
import java.util.*;

/**
 * ALIVE A7: original, deterministic educational games. Every puzzle is generated from (game, level, seed) and every result is verified here,
 * never by a model and never trusted from the browser. No outside assets, no real-money or loot mechanics.
 */
public final class GameEngine {
    private GameEngine() {}

    public record Game(String id, String name, String category, String blurb, int levels, boolean vsAi, boolean interactive, String how) {}
    public static final List<Game> GAMES = List.of(
        new Game("mathsprint", "Maths sprint", "Mathematics", "Ten quick sums from number facts to fractions and percentages. Every answer is checked exactly.", 3, false, false, "Type each answer. Fractions like 3/4 and decimals like 0.75 both work."),
        new Game("sequence", "What comes next?", "Logic and reasoning", "Spot the pattern and give the next number.", 3, false, false, "Look at the numbers and type the next one."),
        new Game("sudoku", "Mini Sudoku", "Logic and reasoning", "Fill the grid so every row, column and box has each number once. 4x4, 6x6 and 9x9.", 3, false, false, "Click a cell, then type a number."),
        new Game("hanoi", "Tower of Hanoi", "Logic and reasoning", "Move the whole stack to the last peg. Never put a bigger disc on a smaller one.", 3, false, false, "Pick a peg to lift the top disc, then pick where to put it."),
        new Game("nim", "Nim against the computer", "Strategy (vs AI)", "Take turns removing objects from heaps. Whoever takes the last object wins.", 3, true, true, "On your turn choose a heap and how many to take."),
        new Game("mastermind", "Code breaker", "Logic and reasoning", "Find the hidden colour code using the feedback from each guess.", 3, false, true, "Pick colours, guess, and read the clues."),
        new Game("memory", "Pairs", "Memory and attention", "Flip cards to find matching pairs in as few tries as you can.", 3, false, false, "Flip two cards at a time."),
        new Game("recall", "Sequence recall", "Memory and attention", "Remember the sequence, then type it back. It gets one step longer each round.", 3, false, false, "Watch, then type what you saw."));

    public static Game game(String id) { return GAMES.stream().filter(g -> g.id().equals(id)).findFirst().orElse(null); }
    static Random rnd(String game, int level, long seed) { return new Random(seed * 1_000_003L + level * 7919L + game.hashCode()); }
    static int stars(double score) { return score >= 90 ? 3 : score >= 65 ? 2 : score > 0 ? 1 : 0; }
    public static Map<String, Object> res2(int correct, int total, String text) { return res(correct, total, text); }
    static Map<String, Object> res(int correct, int total, String text) { double sc = total == 0 ? 0 : Math.round(1000.0 * correct / total) / 10.0; Map<String, Object> m = new LinkedHashMap<>(); m.put("correct", correct); m.put("total", total); m.put("score", sc); m.put("stars", stars(sc)); m.put("explanation", text); m.put("finished", true); return m; }

    // ============ public puzzle (never contains answers) ============
    public static Map<String, Object> puzzle(String game, int level, long seed) {
        Random r = rnd(game, level, seed); Map<String, Object> p = new LinkedHashMap<>();
        switch (game) {
            case "mathsprint" -> p.put("questions", sprint(level, r).stream().map(q -> q[0]).toList());
            case "sequence" -> p.put("questions", sequences(level, r).stream().map(q -> Map.of("terms", q.terms)).toList());
            case "sudoku" -> { int[][] g = sudoku(level, r)[0]; p.put("size", g.length); p.put("box", boxOf(g.length)); p.put("grid", g); }
            case "hanoi" -> p.put("discs", level + 2);
            case "nim" -> p.put("heaps", heaps(level, r));
            case "mastermind" -> { p.put("pegs", level + 2); p.put("colours", level == 1 ? 5 : 6); p.put("attempts", 10); }
            case "memory" -> p.put("layout", memory(level, r));
            case "recall" -> p.put("sequences", recall(level, r));
            default -> throw new IllegalArgumentException("Unknown game");
        }
        return p;
    }

    // ============ one-shot verification ============
    @SuppressWarnings("unchecked")
    public static Map<String, Object> verify(String game, int level, long seed, Map<String, Object> sub, long seconds) {
        Random r = rnd(game, level, seed);
        switch (game) {
            case "mathsprint" -> { var qs = sprint(level, r); List<?> a = list(sub.get("answers")); int ok = 0; List<String> wrong = new ArrayList<>();
                for (int i = 0; i < qs.size(); i++) { String given = i < a.size() && a.get(i) != null ? a.get(i).toString().trim() : ""; String exact = MathEval.eval(qs.get(i)[1]).text(); boolean good; try { good = !given.isEmpty() && MathEval.eval(given).equals(MathEval.eval(qs.get(i)[1])); } catch (RuntimeException e) { good = false; } if (good) ok++; else wrong.add(qs.get(i)[0] + " = " + exact); }
                return res(ok, qs.size(), wrong.isEmpty() ? "All correct." : "To review: " + String.join("; ", wrong)); }
            case "sequence" -> { var qs = sequences(level, r); List<?> a = list(sub.get("answers")); int ok = 0; List<String> wrong = new ArrayList<>();
                for (int i = 0; i < qs.size(); i++) { String given = i < a.size() && a.get(i) != null ? a.get(i).toString().trim() : ""; boolean good; try { good = !given.isEmpty() && MathEval.eval(given).equals(MathEval.Frac.of(qs.get(i).next, 1)); } catch (RuntimeException e) { good = false; } if (good) ok++; else wrong.add(qs.get(i).terms + " next is " + qs.get(i).next + " (" + qs.get(i).rule + ")"); }
                return res(ok, qs.size(), wrong.isEmpty() ? "All correct." : "To review: " + String.join("; ", wrong)); }
            case "sudoku" -> { int[][] puz = sudoku(level, r)[0]; int n = puz.length; List<?> rows = list(sub.get("grid")); if (rows.size() != n) throw new IllegalArgumentException("Grid must be " + n + " by " + n);
                int[][] g = new int[n][n]; for (int i = 0; i < n; i++) { List<?> row = list(rows.get(i)); if (row.size() != n) throw new IllegalArgumentException("Grid must be " + n + " by " + n); for (int j = 0; j < n; j++) g[i][j] = Integer.parseInt(String.valueOf(row.get(j))); }
                for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) if (puz[i][j] != 0 && g[i][j] != puz[i][j]) return fail("A starting number was changed.");
                String bad = sudokuProblem(g); if (bad != null) return fail(bad + " Check it and try again; your game is still open.");
                long par = n == 4 ? 120 : n == 6 ? 300 : 900; double sc = seconds <= par ? 100 : seconds <= 2 * par ? 80 : 60; Map<String, Object> m = res(1, 1, "Solved. Each row, column and box has every number once."); m.put("score", sc); m.put("stars", stars(sc)); return m; }
            case "hanoi" -> { int n = level + 2; int[][] pegs = new int[3][n + 1]; int[] h = new int[3]; for (int d = n; d >= 1; d--) pegs[0][h[0]++] = d; List<?> mv = list(sub.get("moves")); if (mv.size() > 4096) throw new IllegalArgumentException("Too many moves");
                for (Object o : mv) { List<?> m = list(o); int a = Integer.parseInt(String.valueOf(m.get(0))), b = Integer.parseInt(String.valueOf(m.get(1))); if (a < 0 || a > 2 || b < 0 || b > 2 || a == b || h[a] == 0) return fail("That move list is not legal."); int d = pegs[a][h[a] - 1]; if (h[b] > 0 && pegs[b][h[b] - 1] < d) return fail("A bigger disc was placed on a smaller one."); h[a]--; pegs[b][h[b]++] = d; }
                if (h[2] != n) return fail("The stack is not on the last peg yet."); int opt = (1 << n) - 1; double sc = Math.round(1000.0 * opt / mv.size()) / 10.0; Map<String, Object> m = res(1, 1, "Solved in " + mv.size() + " moves. The fewest possible is " + opt + " (2 to the power " + n + ", minus 1). Idea: to move n discs, first move the top n-1 out of the way."); m.put("score", sc); m.put("stars", mv.size() == opt ? 3 : mv.size() <= opt * 1.5 ? 2 : 1); return m; }
            case "memory" -> { List<String> lay = memory(level, r); boolean[] done = new boolean[lay.size()]; int matched = 0, tries = 0; for (Object o : list(sub.get("flips"))) { List<?> m = list(o); int a = Integer.parseInt(String.valueOf(m.get(0))), b = Integer.parseInt(String.valueOf(m.get(1))); if (a == b || a < 0 || b < 0 || a >= lay.size() || b >= lay.size() || done[a] || done[b]) return fail("That flip list is not valid."); tries++; if (lay.get(a).equals(lay.get(b))) { done[a] = done[b] = true; matched++; } }
                if (matched * 2 != lay.size()) return fail("Not all pairs are found yet."); double sc = Math.round(1000.0 * matched / tries) / 10.0; Map<String, Object> m = res(1, 1, "All " + matched + " pairs found in " + tries + " tries."); m.put("score", sc); m.put("stars", tries <= matched * 1.5 ? 3 : tries <= matched * 2.5 ? 2 : 1); return m; }
            case "recall" -> { var seqs = recall(level, r); List<?> a = list(sub.get("answers")); int ok = 0; for (int i = 0; i < seqs.size(); i++) if (i < a.size() && a.get(i) != null && a.get(i).toString().replaceAll("\\s", "").equals(seqs.get(i))) ok++;
                return res(ok, seqs.size(), "This is a practice game. It does not measure intelligence or memory ability, and results vary day to day."); }
            default -> throw new IllegalArgumentException("This game is played move by move");
        }
    }
    private static Map<String, Object> fail(String text) { Map<String, Object> m = new LinkedHashMap<>(); m.put("correct", 0); m.put("total", 1); m.put("score", 0.0); m.put("stars", 0); m.put("explanation", text); m.put("finished", false); return m; }
    private static List<?> list(Object o) { if (o instanceof List<?> l) return l; throw new IllegalArgumentException("Expected a list"); }

    // ============ maths sprint ============
    static List<String[]> sprint(int level, Random r) {
        List<String[]> q = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            if (level == 1) { int a = 1 + r.nextInt(20), b = 1 + r.nextInt(20); if (r.nextBoolean()) q.add(new String[] { a + " + " + b, a + "+" + b }); else { int hi = Math.max(a, b), lo = Math.min(a, b); q.add(new String[] { hi + " − " + lo, hi + "-" + lo }); } }
            else if (level == 2) { int t = r.nextInt(4), a = 2 + r.nextInt(11), b = 2 + r.nextInt(11), c = 1 + r.nextInt(9);
                switch (t) { case 0 -> q.add(new String[] { a + " × " + b, a + "*" + b }); case 1 -> q.add(new String[] { (a * b) + " ÷ " + b, (a * b) + "/" + b }); case 2 -> q.add(new String[] { a + " + " + b + " × " + c, a + "+" + b + "*" + c }); default -> q.add(new String[] { "(" + a + " + " + c + ") × " + b, "(" + a + "+" + c + ")*" + b }); } }
            else { int t = r.nextInt(4), a = 1 + r.nextInt(5), b = 2 + r.nextInt(6), c = 1 + r.nextInt(5), d = 2 + r.nextInt(6);
                switch (t) { case 0 -> q.add(new String[] { a + "/" + b + " + " + c + "/" + d, a + "/" + b + "+" + c + "/" + d }); case 1 -> { int p = 5 * (1 + r.nextInt(19)), n = 20 * (1 + r.nextInt(10)); q.add(new String[] { p + "% of " + n, "(" + p + "/100)*" + n }); } case 2 -> { double x = (1 + r.nextInt(9)) / 2.0; int n = 2 + r.nextInt(12); q.add(new String[] { x + " × " + n, x + "*" + n }); } default -> q.add(new String[] { a + "/" + b + " × " + c + "/" + d, "(" + a + "/" + b + ")*(" + c + "/" + d + ")" }); } }
        }
        return q;
    }

    // ============ sequences ============
    record Seq(List<Long> terms, long next, String rule) {}
    static List<Seq> sequences(int level, Random r) {
        List<Seq> out = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            int type = r.nextInt(level == 1 ? 2 : level == 2 ? 4 : 6); List<Long> t = new ArrayList<>(); String rule;
            switch (type) {
                case 0 -> { long a = 1 + r.nextInt(20), d = 2 + r.nextInt(9); for (int k = 0; k < 6; k++) t.add(a + d * k); rule = "add " + d + " each time"; }
                case 1 -> { long a = 1 + r.nextInt(4), m = 2 + r.nextInt(2); long v = a; for (int k = 0; k < 6; k++) { t.add(v); v *= m; } rule = "multiply by " + m + " each time"; }
                case 2 -> { long off = r.nextInt(5); for (int k = 1; k <= 6; k++) t.add((long) k * k + off); rule = "square numbers" + (off == 0 ? "" : " plus " + off); }
                case 3 -> { long a = 1 + r.nextInt(5), d = 1; long v = a; for (int k = 0; k < 6; k++) { t.add(v); v += d; d++; } rule = "the gap grows by 1 each step"; }
                case 4 -> { long a = 1 + r.nextInt(3), b = 1 + r.nextInt(4); t.add(a); t.add(b); for (int k = 2; k < 6; k++) t.add(t.get(k - 1) + t.get(k - 2)); rule = "each number is the sum of the two before it"; }
                default -> { long a = 10 + r.nextInt(20), up = 3 + r.nextInt(5), down = 1 + r.nextInt(2); long v = a; for (int k = 0; k < 6; k++) { t.add(v); v += (k % 2 == 0) ? up : -down; } rule = "add " + up + ", then subtract " + down + ", repeating"; }
            }
            out.add(new Seq(new ArrayList<>(t.subList(0, 5)), t.get(5), rule));
        }
        return out;
    }

    // ============ sudoku ============
    static int[] boxOf(int n) { return n == 4 ? new int[] { 2, 2 } : n == 6 ? new int[] { 2, 3 } : new int[] { 3, 3 }; }
    /** returns {puzzle, solution} */
    static int[][][] sudoku(int level, Random r) {
        int n = level == 1 ? 4 : level == 2 ? 6 : 9; int[][] sol = new int[n][n]; fill(sol, r);
        int[][] puz = new int[n][]; for (int i = 0; i < n; i++) puz[i] = sol[i].clone();
        List<Integer> cells = new ArrayList<>(); for (int i = 0; i < n * n; i++) cells.add(i); Collections.shuffle(cells, r); int keep = n == 4 ? 7 : n == 6 ? 15 : 34, left = n * n;
        for (int c : cells) { if (left <= keep) break; int i = c / n, j = c % n, v = puz[i][j]; puz[i][j] = 0; if (count(puz, 2) != 1) puz[i][j] = v; else left--; }
        return new int[][][] { puz, sol };
    }
    private static boolean fill(int[][] g, Random r) { int n = g.length; for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) if (g[i][j] == 0) { List<Integer> v = new ArrayList<>(); for (int k = 1; k <= n; k++) v.add(k); Collections.shuffle(v, r); for (int k : v) if (ok(g, i, j, k)) { g[i][j] = k; if (fill(g, r)) return true; g[i][j] = 0; } return false; } return true; }
    private static boolean ok(int[][] g, int i, int j, int k) { int n = g.length; int[] b = boxOf(n); for (int x = 0; x < n; x++) if (g[i][x] == k || g[x][j] == k) return false; int bi = i / b[0] * b[0], bj = j / b[1] * b[1]; for (int x = 0; x < b[0]; x++) for (int y = 0; y < b[1]; y++) if (g[bi + x][bj + y] == k) return false; return true; }
    private static int count(int[][] g, int limit) { int n = g.length, bi = -1, bj = -1, best = 99; List<Integer> bc = null;
        for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) if (g[i][j] == 0) { List<Integer> c = new ArrayList<>(); for (int k = 1; k <= n; k++) if (ok(g, i, j, k)) c.add(k); if (c.size() < best) { best = c.size(); bi = i; bj = j; bc = c; } }
        if (bi < 0) return 1; int total = 0; for (int k : bc) { g[bi][bj] = k; total += count(g, limit - total); g[bi][bj] = 0; if (total >= limit) break; } return total; }
    static String sudokuProblem(int[][] g) { int n = g.length; int[] b = boxOf(n);
        for (int i = 0; i < n; i++) { boolean[] row = new boolean[n + 1], col = new boolean[n + 1]; for (int j = 0; j < n; j++) { int a = g[i][j], c = g[j][i]; if (a < 1 || a > n) return "Every cell needs a number from 1 to " + n + "."; if (row[a]) return "Row " + (i + 1) + " repeats a number."; row[a] = true; if (col[c]) return "Column " + (i + 1) + " repeats a number."; col[c] = true; } }
        for (int bi = 0; bi < n; bi += b[0]) for (int bj = 0; bj < n; bj += b[1]) { boolean[] seen = new boolean[n + 1]; for (int x = 0; x < b[0]; x++) for (int y = 0; y < b[1]; y++) { int a = g[bi + x][bj + y]; if (seen[a]) return "A box repeats a number."; seen[a] = true; } } return null; }

    // ============ memory / recall ============
    static List<String> memory(int level, Random r) { String[] sym = { "★", "●", "▲", "■", "◆", "♥", "♣", "♠", "☀", "☂", "☘", "♪" }; int pairs = level == 1 ? 6 : level == 2 ? 8 : 10; List<String> l = new ArrayList<>(); List<String> pool = new ArrayList<>(Arrays.asList(sym)); Collections.shuffle(pool, r); for (int i = 0; i < pairs; i++) { l.add(pool.get(i)); l.add(pool.get(i)); } Collections.shuffle(l, r); return l; }
    static List<String> recall(int level, Random r) { List<String> out = new ArrayList<>(); for (int round = 0; round < 5; round++) { StringBuilder sb = new StringBuilder(); for (int k = 0; k < level + 2 + round; k++) sb.append(r.nextInt(10)); out.add(sb.toString()); } return out; }

    // ============ nim (vs AI) ============
    static int[] heaps(int level, Random r) { if (level == 1) return new int[] { 3, 4, 5 }; int n = level == 2 ? 3 : 4, max = level == 2 ? 9 : 12; int[] h = new int[n]; for (int i = 0; i < n; i++) h[i] = 3 + r.nextInt(max - 2); if (xor(h) == 0) h[0]++; return h; }
    static int xor(int[] h) { int x = 0; for (int v : h) x ^= v; return x; }
    /** AI move [heap, count]. Level controls how often it plays the perfect move. */
    static int[] aiMove(int[] h, int level, Random r) {
        double perfect = level == 1 ? 0.4 : level == 2 ? 0.75 : 1.0; int x = xor(h);
        if (x != 0 && r.nextDouble() < perfect) for (int i = 0; i < h.length; i++) if ((h[i] ^ x) < h[i]) return new int[] { i, h[i] - (h[i] ^ x) };
        List<Integer> ok = new ArrayList<>(); for (int i = 0; i < h.length; i++) if (h[i] > 0) ok.add(i); int i = ok.get(r.nextInt(ok.size())); return new int[] { i, 1 + r.nextInt(h[i]) };
    }
    public static int[] hintNim(int[] h) { int x = xor(h); if (x != 0) for (int i = 0; i < h.length; i++) if ((h[i] ^ x) < h[i]) return new int[] { i, h[i] - (h[i] ^ x) }; for (int i = 0; i < h.length; i++) if (h[i] > 0) return new int[] { i, 1 }; return new int[] { 0, 0 }; }

    // ============ interactive games: state is the move history, replayed from the seed ============
    @SuppressWarnings("unchecked")
    public static Map<String, Object> move(String game, int level, long seed, List<Map<String, Object>> history, Map<String, Object> mv) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (game.equals("nim")) {
            Random r = rnd(game, level, seed); int[] h = heaps(level, r); Random ar = new Random(seed ^ 0x5DEECE66DL); List<Map<String, Object>> log = new ArrayList<>(); String winner = null;
            List<Map<String, Object>> all = new ArrayList<>(history); all.add(mv);
            for (Map<String, Object> m : all) { if (winner != null) throw new IllegalArgumentException("The game is over"); int hi = Integer.parseInt(String.valueOf(m.get("heap"))), c = Integer.parseInt(String.valueOf(m.get("count"))); if (hi < 0 || hi >= h.length || c < 1 || c > h[hi]) throw new IllegalArgumentException("Take 1 or more from a heap that has enough"); h[hi] -= c; log.add(Map.of("by", "you", "heap", hi, "count", c)); if (Arrays.stream(h).sum() == 0) { winner = "you"; break; }
                int[] a = aiMove(h, level, ar); h[a[0]] -= a[1]; log.add(Map.of("by", "computer", "heap", a[0], "count", a[1])); if (Arrays.stream(h).sum() == 0) winner = "computer"; }
            out.put("heaps", h); out.put("log", log); out.put("finished", winner != null);
            if (winner != null) { double sc = winner.equals("you") ? 100 : 0; out.put("winner", winner); out.put("score", sc); out.put("stars", winner.equals("you") ? 3 : 0); out.put("explanation", "Winning idea: after your move, the XOR (nim-sum) of the heap sizes should be 0. Then whatever the other player does, you can answer so it becomes 0 again." + (winner.equals("you") ? "" : " Next time try to leave a nim-sum of 0.")); }
            else { int[] hint = hintNim(h); out.put("hint", "A strong move: take " + hint[1] + " from heap " + (hint[0] + 1) + "."); }
            return out;
        }
        if (game.equals("mastermind")) {
            Random r = rnd(game, level, seed); int pegs = level + 2, cols = level == 1 ? 5 : 6; int[] secret = new int[pegs]; for (int i = 0; i < pegs; i++) secret[i] = r.nextInt(cols); List<Map<String, Object>> rows = new ArrayList<>(); boolean won = false;
            List<Map<String, Object>> all = new ArrayList<>(history); all.add(mv);
            for (Map<String, Object> m : all) { if (won || rows.size() >= 10) throw new IllegalArgumentException("The game is over"); List<?> g = list(m.get("guess")); if (g.size() != pegs) throw new IllegalArgumentException("Guess needs " + pegs + " colours"); int[] gu = new int[pegs]; for (int i = 0; i < pegs; i++) { gu[i] = Integer.parseInt(String.valueOf(g.get(i))); if (gu[i] < 0 || gu[i] >= cols) throw new IllegalArgumentException("Colours are 0 to " + (cols - 1)); }
                int exact = 0; int[] cs = new int[cols], cg = new int[cols]; for (int i = 0; i < pegs; i++) { if (gu[i] == secret[i]) exact++; else { cs[secret[i]]++; cg[gu[i]]++; } } int part = 0; for (int c = 0; c < cols; c++) part += Math.min(cs[c], cg[c]);
                rows.add(Map.of("guess", gu, "exact", exact, "partial", part)); won = exact == pegs; }
            out.put("rows", rows); boolean over = won || rows.size() >= 10; out.put("finished", over);
            if (over) { double sc = won ? Math.max(40, 100 - (rows.size() - 1) * 8) : 0; out.put("won", won); out.put("score", sc); out.put("stars", won ? (rows.size() <= 5 ? 3 : rows.size() <= 8 ? 2 : 1) : 0); out.put("secret", secret);
                out.put("explanation", "Each clue narrows the possibilities. 'In place' means the right colour in the right spot; 'elsewhere' means the right colour in the wrong spot. Try to choose guesses that are still possible given every earlier clue."); }
            return out;
        }
        throw new IllegalArgumentException("This game is not played move by move");
    }
}
