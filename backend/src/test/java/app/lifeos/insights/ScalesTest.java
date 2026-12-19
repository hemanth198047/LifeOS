package app.lifeos.insights;

import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class ScalesTest {
    @Test void insufficientDataIsNullNotZero() {
        assertNull(Scales.effort(0, 2, 0, 0)); assertNull(Scales.smart(2, 2, 2)); assertNull(Scales.focus(30, 60, 1, 0)); assertNull(Scales.learning(4, 4, 2, 0, 0)); assertNull(Scales.planning(2, 2, 2, 2)); assertNull(Scales.alignment(2, 2)); assertNull(Scales.balance(4, 0, 1, 1, 4)); assertNull(Scales.balance(7, 0, 1, 1, 2)); assertNull(Scales.effort(0, 7, 0, 0));
    }
    @Test void effortUsesDaysNotHours() { assertEquals(100, Scales.effort(6, 7, 0, 0)); assertEquals(89, Scales.effort(5, 7, 0, 0)); assertEquals(18, Scales.effort(1, 7, 0, 0)); assertTrue(Scales.effort(7, 7, 0, 3) < 100 || Scales.effort(7, 7, 3, 3) == 100); }
    @Test void restDaysAreNotPenalisedBecauseTheyLeaveTheDenominator() { assertEquals(100, Scales.effort(3, 3, 0, 0)); assertTrue(Scales.effort(3, 3, 0, 0) > Scales.effort(3, 4, 0, 0)); }
    @Test void smartWorkNeedsPriorities() { assertEquals(100, Scales.smart(4, 4, 4)); assertEquals(60, Scales.smart(4, 4, 0)); assertEquals(0, Scales.smart(3, 0, 0)); }
    @Test void focusPenaltyIsBounded() { assertEquals(100, Scales.focus(120, 120, 3, 0)); assertEquals(80, Scales.focus(120, 120, 2, 100)); assertEquals(50, Scales.focus(60, 120, 2, 0)); }
    @Test void learningRewardsBreadthAndImprovement() { int low = Scales.learning(10, 5, 1, 10, 8), high = Scales.learning(10, 9, 3, 10, 5); assertTrue(high > low); assertTrue(high <= 100); }
    @Test void planningAveragesAvailableParts() { assertEquals(50, Scales.planning(4, 2, 0, 0)); assertEquals(75, Scales.planning(4, 4, 4, 2)); }
    @Test void balanceNeverNegative() { assertTrue(Scales.balance(7, 7, 1, 0, 5) >= 0); assertEquals(100, Scales.balance(7, 0, 1, 1, 5)); }
    @Test void descriptiveWords() { assertEquals("Not enough information yet", Scales.words(null)); assertEquals("Going really well", Scales.words(90)); assertEquals("A good place to start small", Scales.words(10)); }
    @Test void tipsAreOriginalAndDeterministicAndFilterable() {
        assertTrue(Tips.ALL.stream().noneMatch(t -> t.text().contains("\u201c") || t.text().contains("said ")));
        var a = Tips.pick(Set.of("missed"), Set.of(), 2, 5); assertEquals(a, Tips.pick(Set.of("missed"), Set.of(), 2, 5)); assertTrue(a.stream().anyMatch(t -> t.when().equals("missed")));
        assertTrue(Tips.pick(Set.of(), Set.of("memory"), 3, 1).stream().allMatch(t -> t.category().equals("memory")));
        assertTrue(Tips.pick(Set.of(), Set.of("exam"), 3, 1).stream().noneMatch(t -> t.when().equals("exam_near")));   // exam tips only appear when an exam is near
    }
}
