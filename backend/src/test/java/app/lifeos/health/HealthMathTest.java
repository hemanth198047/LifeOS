package app.lifeos.health;

import static org.junit.jupiter.api.Assertions.*;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class HealthMathTest {
    @Test void sleepCrossesMidnight() { assertEquals(450, HealthMath.sleepMinutes(LocalTime.of(23, 0), LocalTime.of(6, 30))); assertEquals(30, HealthMath.sleepMinutes(LocalTime.of(13, 0), LocalTime.of(13, 30))); }
    @Test void scoreNeedsTwoPartsAndCapsAtGoal() {
        assertNull(HealthMath.score(30, 30, null, 8, null, 2000, null).get("value"));
        var s = HealthMath.score(90, 30, 240, 8, null, null, null); assertEquals(75, s.get("value")); assertEquals("partial: 2 of 3", s.get("confidence"));
    }
    @Test void bmiIsForAdultsOnly() {
        LocalDate today = LocalDate.of(2026, 12, 23);
        assertEquals(22.9, HealthMath.adultBmi(LocalDate.of(1990, 1, 1), today, 175.0, 70.0));
        assertNull(HealthMath.adultBmi(LocalDate.of(2012, 1, 1), today, 175.0, 70.0)); assertNull(HealthMath.adultBmi(null, today, 175.0, 70.0));
    }
    @Test void countsOnlyDosesAlreadyDue() {
        var times = List.of(LocalTime.of(8, 0), LocalTime.of(20, 0)); LocalDate d = LocalDate.of(2026, 12, 23);
        assertEquals(3, HealthMath.dosesDue(times, d.minusDays(29), d, d.minusDays(1), null, d.atTime(12, 0)));
    }
}
