package app.lifeos.curriculum;

import static org.junit.jupiter.api.Assertions.*;
import app.lifeos.learning.MathEval;
import org.junit.jupiter.api.Test;

class MathEvalTest {
    @Test void fractions() { assertEquals("5/6", MathEval.eval("1/2 + 1/3").text()); assertEquals("1/6", MathEval.eval("1/2 - 1/3").text()); assertEquals("2/3", MathEval.eval("(1/2)/(3/4)").text()); }
    @Test void decimalsAreExact() { assertEquals("3/10", MathEval.eval("0.1+0.2").text()); assertTrue(MathEval.matches("0.1+0.2", "0.3")); }
    @Test void precedenceAndUnary() { assertEquals("14", MathEval.eval("2+3*4").text()); assertEquals("-8", MathEval.eval("-2^3").text()); assertEquals("20", MathEval.eval("(2+3)*4").text()); assertEquals("1/8", MathEval.eval("2^-3").text()); }
    @Test void unicodeOperators() { assertEquals("6", MathEval.eval("2×3").text()); assertEquals("2", MathEval.eval("4÷2").text()); }
    @Test void wrongAnswersRejected() { assertFalse(MathEval.matches("1/2+1/3", "2/5")); assertTrue(MathEval.matches("1/2+1/3", "10/12")); }
    @Test void badInputRejected() {
        for (String s : new String[] { "", "2+", "(1", "1/0", "2^100", "abc", "1..2", "2 3" }) assertThrows(RuntimeException.class, () -> MathEval.eval(s), s);
        assertThrows(RuntimeException.class, () -> MathEval.eval("1".repeat(300)));
    }
}
