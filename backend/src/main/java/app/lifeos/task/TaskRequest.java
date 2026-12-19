package app.lifeos.task;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Full task payload used for create and update (PUT = replace of the editable fields). */
public record TaskRequest(
    @NotBlank @Size(max = 500) String title,
    @Size(max = 20000) String description,
    @Pattern(regexp = "todo|in_progress|waiting|someday|done|cancelled") String status,
    @Min(0) @Max(4) Integer priority,
    @Min(1) @Max(5) Integer importance,
    @Min(1) @Max(5) Integer urgency,
    @Pattern(regexp = "low|medium|high") String energy,
    @Min(1) @Max(5) Integer difficulty,
    @Min(1) @Max(5) Integer value,
    @Min(0) Integer estimateMinutes,
    @Min(0) Integer actualMinutes,
    LocalDate startDate, LocalDate dueDate, LocalTime dueTime, @Size(max = 64) String dueTz, LocalDate deadline,
    UUID lifeAreaId, UUID parentId,
    @Size(max = 500) String recurrenceRrule,
    @Pattern(regexp = "calendar|completion") String recurrenceMode,
    LocalDate recurrenceUntil,
    @Size(max = 200) String waitingFor, @Size(max = 200) String delegatedTo,
    List<@NotBlank @Size(max = 50) String> tags,
    List<@Min(0) Integer> reminders,
    Map<String, Object> customFields) {}
