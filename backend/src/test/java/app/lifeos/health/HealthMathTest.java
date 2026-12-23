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

    @org.junit.jupiter.api.Test void cycleNeedsThreeStartsAndSaysRange() {
        var d = java.time.LocalDate.of(2026, 12, 1);
        org.junit.jupiter.api.Assertions.assertNull(HealthGuides.cycle(java.util.List.of(d, d.minusDays(28))).get("nextStart"));
        var r = HealthGuides.cycle(java.util.List.of(d, d.minusDays(28), d.minusDays(58), d.minusDays(200)));
        org.junit.jupiter.api.Assertions.assertEquals("2026-12-30", r.get("nextStart"));
        org.junit.jupiter.api.Assertions.assertEquals(2, r.get("cyclesUsed"));
    }
    @org.junit.jupiter.api.Test void urgentWordsAndSafeCsv() {
        org.junit.jupiter.api.Assertions.assertTrue(HealthGuides.urgent("I have chest pain"));
        org.junit.jupiter.api.Assertions.assertFalse(HealthGuides.urgent("how do I sleep better"));
        org.junit.jupiter.api.Assertions.assertEquals("'=1+1", HealthPlusController.cell("=1+1"));
        org.junit.jupiter.api.Assertions.assertEquals("\"a,b\"", HealthPlusController.cell("a,b"));
    }
    @org.junit.jupiter.api.Test void workoutRespectsEquipmentImpactAndArea() {
        var w = ExerciseLibrary.session(30, java.util.Set.of(""), true, "legs", 3);
        org.junit.jupiter.api.Assertions.assertTrue(w.size() > 5 && w.stream().allMatch(x -> x.lowImpact() && x.equipment().equals("none") && !x.area().equals("legs")));
    }
    @org.junit.jupiter.api.Test void foodValuesAreParsedAndOddOnesDropped() throws Exception {
        var r = FoodLookup.parse(new com.fasterxml.jackson.databind.ObjectMapper().readTree("{\"products\":[{\"product_name\":\"Oats\",\"brands\":\"Acme,Other\",\"serving_quantity\":\"40\",\"nutriments\":{\"energy-kcal_100g\":389,\"proteins_100g\":\"13.2\",\"fat_100g\":-4}},{\"product_name\":\"\"}]}"));
        org.junit.jupiter.api.Assertions.assertEquals(1, r.size());
        org.junit.jupiter.api.Assertions.assertEquals("Oats (Acme)", r.get(0).get("name"));
        org.junit.jupiter.api.Assertions.assertEquals(13.2, r.get(0).get("proteinG"));
        org.junit.jupiter.api.Assertions.assertNull(r.get(0).get("fatG"));
        org.junit.jupiter.api.Assertions.assertEquals(40.0, r.get(0).get("servingG"));
    }
}
