package app.lifeos.calendar;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record EventRequest(
    UUID calendarId, @NotBlank @Size(max = 500) String title, @Size(max = 20000) String description,
    @Size(max = 500) String location, @Size(max = 1000) String meetingUrl, boolean allDay,
    OffsetDateTime startAt, OffsetDateTime endAt, @Size(max = 64) String tz, LocalDate startDate, LocalDate endDate,
    @Size(max = 500) String rrule, Boolean busy, Boolean locked, @Min(0) @Max(600) Integer travelMinutes,
    List<@Min(0) Integer> reminders) {}
