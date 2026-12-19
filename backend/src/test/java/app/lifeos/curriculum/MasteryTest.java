package app.lifeos.curriculum;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class MasteryTest {
    @Test void firstCorrectAnswerRaisesFromPrior() { assertEquals(0.2 + 0.35 * 0.8, Mastery.update(0, 0, true, 0), 1e-9); }
    @Test void firstWrongAnswerStaysLowButNotNegative() { assertEquals(0.2 - 0.35 * 0.2, Mastery.update(0, 0, false, 0), 1e-9); }
    @Test void hintedCorrectCountsLessThanUnhinted() { assertTrue(Mastery.update(0.5, 5, true, 1) < Mastery.update(0.5, 5, true, 0)); }
    @Test void stableAfterManyCorrect() { double m = 0; for (int i = 0; i < 30; i++) m = Mastery.update(m, i, true, 0); assertTrue(m > 0.97 && m <= 1.0); }
    @Test void oneMissDoesNotWipeOutProgress() { double m = 0.8; assertTrue(Mastery.update(m, 10, false, 0) > 0.6); }
    @Test void fadeIsGentleAndBounded() { assertEquals(0.8, Mastery.effective(0.8, 0), 1e-9); assertEquals(0.8 * 0.6, Mastery.effective(0.8, 3650), 1e-9); assertTrue(Mastery.effective(0.8, 30) > Mastery.effective(0.8, 90)); }
    @Test void labelsAreDescriptiveNeverJudgemental() {
        assertEquals("Not yet explored", Mastery.label(0, 0)); assertEquals("Getting familiar", Mastery.label(0.1, 1)); assertEquals("Building understanding", Mastery.label(0.4, 3));
        assertEquals("Practicing independently", Mastery.label(0.6, 4)); assertEquals("Confident understanding", Mastery.label(0.95, 3)); assertEquals("Ready for advanced applications", Mastery.label(0.95, 6));
    }
    @Test void outlineBuildsLevels() {
        var l = Mastery.outline("Maths\n  Algebra\n    Linear equations\n    - Quadratics\n  Geometry\nPhysics\n\n        Deep jump");
        assertEquals(7, l.size()); assertEquals(0, l.get(0).depth()); assertEquals(1, l.get(1).depth()); assertEquals(2, l.get(2).depth()); assertEquals("Quadratics", l.get(3).title()); assertEquals(1, l.get(4).depth()); assertEquals(0, l.get(5).depth()); assertEquals(1, l.get(6).depth());
    }
    @Test void outlineIgnoresEmptyInput() { assertTrue(Mastery.outline(null).isEmpty()); assertTrue(Mastery.outline("  \n\n").isEmpty()); }
}
