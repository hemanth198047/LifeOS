package app.lifeos.review;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Guided reviews: the app prepares facts from your own records, you answer the questions, and findings can become tasks. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/reviews")
public class ReviewController {
    static final Map<String, String> PERIOD = new LinkedHashMap<>(); static final Map<String, List<String>> QUESTIONS = new LinkedHashMap<>();
    static {
        for (String k : List.of("morning", "midday", "evening", "daily")) PERIOD.put(k, "day");
        PERIOD.put("weekly", "week"); PERIOD.put("monthly", "month"); PERIOD.put("quarterly", "quarter"); PERIOD.put("half_yearly", "half"); PERIOD.put("annual", "year"); PERIOD.put("birthday", "year");
        for (String k : List.of("goal", "habit", "financial", "career", "life_balance", "project")) PERIOD.put(k, "month");
        QUESTIONS.put("morning", List.of("What are my top three outcomes today?", "What could get in the way, and how will I handle it?"));
        QUESTIONS.put("midday", List.of("Am I working on what matters most?", "What should I drop or defer this afternoon?"));
        QUESTIONS.put("evening", List.of("What did I complete today?", "What did I learn?", "What moves to tomorrow, and why?", "Who was involved or needs an update, and where did the work happen?"));
        QUESTIONS.put("daily", List.of("What went well?", "What didn't, and what will I change?"));
        QUESTIONS.put("weekly", List.of("What were this week's wins?", "What slipped, and why?", "Which three outcomes matter most next week?", "Is anything in my inbox or waiting list stuck?", "Which goals did this week serve (the why), and who needs to hear about it?"));
        QUESTIONS.put("monthly", List.of("What progress did I make on my goals?", "Which habits are working, which need adjusting?", "What do I want to do differently next month?"));
        QUESTIONS.put("quarterly", List.of("Which goals deserve more focus, which can be dropped?", "What did I learn this quarter?", "What are the next quarter's priorities?"));
        QUESTIONS.put("half_yearly", List.of("What has changed since the start of the year?", "What should I stop, start and continue?"));
        QUESTIONS.put("annual", List.of("What are my biggest accomplishments this year?", "What was hardest, and what did it teach me?", "What is my theme and top goals for next year?"));
        QUESTIONS.put("birthday", List.of("Who have I become this year?", "What do I want the next year to hold?"));
        QUESTIONS.put("goal", List.of("Which goals have real momentum?", "Which should I rescope, pause or drop?"));
        QUESTIONS.put("habit", List.of("Which habits feel natural now?", "Which should I make smaller or drop?"));
        QUESTIONS.put("financial", List.of("Does my spending match my priorities?", "What one change would help most?"));
        QUESTIONS.put("career", List.of("What skills did I build?", "What do I want my next step to be?"));
        QUESTIONS.put("life_balance", List.of("Which areas of life are getting too little attention?", "What is one small action for each?"));
        QUESTIONS.put("project", List.of("What went well on this project?", "What would I do differently?", "What should be documented for next time?"));
    }
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones; private final ObjectMapper mapper = new ObjectMapper();
    public ReviewController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    static LocalDate[] window(String unit, LocalDate d) {
        return switch (unit) {
            case "week" -> new LocalDate[]{d.with(java.time.DayOfWeek.MONDAY), d.with(java.time.DayOfWeek.MONDAY).plusDays(6)};
            case "month" -> new LocalDate[]{d.withDayOfMonth(1), d.with(TemporalAdjusters.lastDayOfMonth())};
            case "quarter" -> { int q = d.get(IsoFields.QUARTER_OF_YEAR); LocalDate s = LocalDate.of(d.getYear(), (q - 1) * 3 + 1, 1); yield new LocalDate[]{s, s.plusMonths(3).minusDays(1)}; }
            case "half" -> { LocalDate s = LocalDate.of(d.getYear(), d.getMonthValue() <= 6 ? 1 : 7, 1); yield new LocalDate[]{s, s.plusMonths(6).minusDays(1)}; }
            case "year" -> new LocalDate[]{LocalDate.of(d.getYear(), 1, 1), LocalDate.of(d.getYear(), 12, 31)};
            default -> new LocalDate[]{d, d};
        };
    }

    @GetMapping("/prepare")
    Map<String, Object> prepare(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam String kind, @RequestParam(required = false) LocalDate date) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); if (!PERIOD.containsKey(kind)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown review kind");
        ZoneId z = zones.of(u); LocalDate d = date != null ? date : LocalDate.now(z); LocalDate[] w = window(PERIOD.get(kind), d);
        var from = java.sql.Timestamp.from(w[0].atStartOfDay(z).toInstant()); var to = java.sql.Timestamp.from(w[1].plusDays(1).atStartOfDay(z).toInstant());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("tasksCompleted", jdbc.sql("select count(*) from tasks where workspace_id = ? and completed_at >= ? and completed_at < ?").param(ws).param(from).param(to).query(Long.class).single());
        data.put("completedTasks", Crud.rows(jdbc.sql("select id, title from tasks where workspace_id = ? and completed_at >= ? and completed_at < ? order by completed_at desc limit 10").param(ws).param(from).param(to).query().listOfRows()));
        data.put("overdueTasks", Crud.rows(jdbc.sql("select id, title, due_date from tasks where workspace_id = ? and deleted_at is null and status in ('todo','in_progress') and due_date < ? order by due_date limit 10").param(ws).param(w[1].isAfter(LocalDate.now(z)) ? LocalDate.now(z) : w[1]).query().listOfRows()));
        data.put("inboxPending", jdbc.sql("select count(*) from inbox_items where workspace_id = ? and status = 'pending'").param(ws).query(Long.class).single());
        data.put("focusMinutes", jdbc.sql("select coalesce(sum(extract(epoch from (ended_at - started_at)) / 60),0)::int from focus_sessions where user_id = ? and workspace_id = ? and status = 'completed' and started_at >= ? and started_at < ?").param(u).param(ws).param(from).param(to).query(Integer.class).single());
        data.put("trackedMinutes", jdbc.sql("select coalesce(sum(extract(epoch from (ended_at - started_at)) / 60),0)::int from time_entries where user_id = ? and workspace_id = ? and ended_at is not null and started_at >= ? and started_at < ?").param(u).param(ws).param(from).param(to).query(Integer.class).single());
        int days = (int) (w[1].toEpochDay() - w[0].toEpochDay() + 1);
        data.put("habits", Crud.rows(jdbc.sql("select h.id, h.name, count(l.log_date) filter (where l.log_date between ? and ?) logged_days from habits h left join habit_logs l on l.habit_id = h.id where h.user_id = ? and h.workspace_id = ? and h.archived_at is null group by h.id, h.name order by h.name").param(w[0]).param(w[1]).param(u).param(ws).query().listOfRows()));
        data.put("periodDays", days);
        data.put("goals", Crud.rows(jdbc.sql("select id, title, horizon, status, current_value, target_value, target_date from goals where workspace_id = ? and status = 'active' order by target_date nulls last limit 15").param(ws).query().listOfRows()));
        data.put("projects", Crud.rows(jdbc.sql("select id, name, status, target_date from projects where workspace_id = ? and archived_at is null and status in ('planning','active','on_hold') order by target_date nulls last limit 15").param(ws).query().listOfRows()));
        data.put("wellbeing", Crud.rows(jdbc.sql("select m.name, round(avg(l.value),1) average from wellness_logs l join wellness_metrics m on m.id = l.metric_id where m.user_id = ? and m.workspace_id = ? and l.log_date between ? and ? group by m.name order by m.name").param(u).param(ws).param(w[0]).param(w[1]).query().listOfRows()));
        data.put("journalEntries", jdbc.sql("select count(*) from journal_entries where user_id = ? and workspace_id = ? and entry_date between ? and ?").param(u).param(ws).param(w[0]).param(w[1]).query(Long.class).single());
        return Map.of("kind", kind, "periodStart", w[0], "periodEnd", w[1], "questions", QUESTIONS.get(kind), "data", data);
    }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String q, @RequestParam(required = false) String kind) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql("select id, kind, period_start, period_end, completed_at, answers::text answers from reviews where user_id = ? and workspace_id = ? and (?::text is null or kind = ?) and (?::text is null or search @@ websearch_to_tsquery('simple', ?)) order by period_end desc, created_at desc limit 100")
            .param(u).param(ws).param(kind).param(kind).param(q == null || q.isBlank() ? null : q).param(q == null || q.isBlank() ? null : q).query().listOfRows());
    }

    @PostMapping
    Map<String, Object> save(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) throws Exception {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String kind = String.valueOf(b.get("kind")); if (!PERIOD.containsKey(kind)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown review kind");
        String answers = mapper.writeValueAsString(b.getOrDefault("answers", Map.of())); if (answers.length() > 200_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Review too large");
        boolean done = Boolean.TRUE.equals(b.get("complete"));
        if (b.get("id") != null) {
            if (jdbc.sql("update reviews set answers = cast(? as jsonb), completed_at = case when ? then coalesce(completed_at, now()) else completed_at end where id = cast(? as uuid) and user_id = ? and workspace_id = ?").param(answers).param(done).param(b.get("id").toString()).param(u).param(ws).update() == 0) throw ApiException.notFound("Review");
            return Map.of("id", b.get("id")); }
        UUID id = jdbc.sql("insert into reviews(workspace_id, user_id, kind, period_start, period_end, answers, completed_at) values (?,?,?,cast(? as date),cast(? as date),cast(? as jsonb),case when ? then now() end) returning id")
            .param(ws).param(u).param(kind).param(String.valueOf(b.get("periodStart"))).param(String.valueOf(b.get("periodEnd"))).param(answers).param(done).query(UUID.class).single();
        return Map.of("id", id); }

    /** Turn a review finding into a task. */
    @PostMapping("/tasks")
    Map<String, Object> toTask(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String title = String.valueOf(b.get("title") == null ? "" : b.get("title")).trim(); if (title.isEmpty() || title.length() > 500) throw new ApiException(HttpStatus.BAD_REQUEST, "title required (max 500)");
        return Map.of("id", jdbc.sql("insert into tasks(workspace_id, title, created_by) values (?,?,?) returning id").param(ws).param(title).param(u).query(UUID.class).single()); }

    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
