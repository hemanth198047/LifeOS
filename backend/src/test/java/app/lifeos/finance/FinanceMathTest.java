package app.lifeos.finance;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;

class FinanceMathTest {
    private static FinanceMath.Txn t(String id, String date, String type, String amount, String category, String note) { return new FinanceMath.Txn(id, LocalDate.parse(date), type, new BigDecimal(amount), category, note); }

    @Test void readsBankStatementWithPreambleAndDayFirstDates() {
        var p = StatementParser.parse("My Bank\nAccount,XXXX1234\n\nDate,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance\n05/12/2026,UPI-SWIGGY-123@ybl,\"1,250.50\",,100\n25/12/2026,SALARY DEC,,\"50,000.00\",100\n********,,,,\n");
        assertEquals(2, p.rows().size()); assertEquals(LocalDate.parse("2026-12-05"), p.rows().get(0).date()); assertEquals("expense", p.rows().get(0).type());
        assertEquals(new BigDecimal("1250.50"), p.rows().get(0).amount()); assertEquals("income", p.rows().get(1).type()); assertTrue(p.errors().isEmpty());
    }
    @Test void readsSignedAndDrCrAmounts() {
        var p = StatementParser.parse("Transaction Date;Description;Amount;Dr/Cr\n1 Dec 2026;A;100;DR\n2 Dec 2026;B;200;CR\n");
        assertEquals("expense", p.rows().get(0).type()); assertEquals("income", p.rows().get(1).type());
        assertEquals("expense", StatementParser.parse("date,amount\n2026-12-01,-5\n").rows().get(0).type());
        assertEquals("expense", StatementParser.parse("date,amount\n2026-12-01,12.50Dr\n").rows().get(0).type());
        assertThrows(IllegalArgumentException.class, () -> StatementParser.parse("a,b\n1,2\n"));
    }
    @Test void categorisesAndLearns() {
        assertEquals("Food", FinanceMath.categorise("UPI/SWIGGY/998877", "expense", Map.of()));
        assertEquals("Salary", FinanceMath.categorise("NEFT SALARY", "income", Map.of()));
        assertEquals("Family", FinanceMath.categorise("UPI/RAVI KUMAR/1", "expense", Map.of(FinanceMath.merchant("UPI/RAVI KUMAR/2"), "Family")));
        assertEquals("Uncategorised", FinanceMath.categorise("xyz", "expense", Map.of()));
    }
    @Test void findsRepeatsDuplicatesAndForecasts() {
        var l = List.of(t("1", "2026-09-05", "expense", "649", "Subscriptions", "NETFLIX"), t("2", "2026-10-05", "expense", "649", "Subscriptions", "NETFLIX"), t("3", "2026-11-05", "expense", "649", "Subscriptions", "NETFLIX"),
            t("4", "2026-12-05", "expense", "649", "Subscriptions", "NETFLIX"), t("5", "2026-12-05", "expense", "649", "Subscriptions", "NETFLIX"));
        assertEquals("monthly", FinanceMath.repeating(l.subList(0, 4)).get(0).get("cycle"));
        assertEquals(1, FinanceMath.duplicates(l).size());
        var f = FinanceMath.forecast(l.subList(0, 3), LocalDate.parse("2026-12-01"));
        assertEquals(new BigDecimal("649.00"), f.get("averageExpense")); assertEquals(3, f.get("monthsUsed"));
        assertEquals(new BigDecimal("700"), FinanceMath.suggestBudgets(l, LocalDate.parse("2026-12-20")).get("Subscriptions"));
    }
    @Test void highestRateFirstCostsNoMoreInterest() {
        var debts = List.of(new FinanceMath.Debt("card", new BigDecimal("50000"), new BigDecimal("36"), new BigDecimal("2500")), new FinanceMath.Debt("car", new BigDecimal("20000"), new BigDecimal("9"), new BigDecimal("2000")));
        var a = FinanceMath.payoff(debts, new BigDecimal("3000"), true); var b = FinanceMath.payoff(debts, new BigDecimal("3000"), false);
        assertTrue((Boolean) a.get("finishes")); assertTrue(((BigDecimal) a.get("totalInterest")).compareTo((BigDecimal) b.get("totalInterest")) <= 0);
    }
}
