-- ALIVE A4: curriculum, mastery, questions, diagnostics. Includes one small starter curriculum written by the project author (not reviewed by a teacher: verified=false).
create table curricula (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid references users(id) on delete cascade,      -- null = built-in starter, read-only (copy to edit)
    title text not null, board text, grade text, subject text,
    source text not null default 'manual' check (source in ('starter','manual','import')),
    verified boolean not null default false,                   -- extracted or AI-made outlines stay unverified until the owner confirms
    created_at timestamptz not null default now()
);
create index curricula_owner_idx on curricula(owner_id);
create table curriculum_nodes (
    id uuid primary key default gen_random_uuid(),
    curriculum_id uuid not null references curricula(id) on delete cascade,
    parent_id uuid references curriculum_nodes(id) on delete cascade,
    kind text not null default 'topic' check (kind in ('unit','chapter','topic','subtopic','objective')),
    title text not null, description text, position int not null default 0,
    est_minutes int check (est_minutes is null or est_minutes between 0 and 6000),
    exam_relevance text                                        -- free text from the user; no weightages are assumed
);
create index cnodes_cur_idx on curriculum_nodes(curriculum_id);
create table curriculum_edges (                                -- prerequisite -> dependent
    prereq_id uuid not null references curriculum_nodes(id) on delete cascade,
    node_id uuid not null references curriculum_nodes(id) on delete cascade,
    primary key (prereq_id, node_id), check (prereq_id <> node_id)
);
create table skill_mastery (
    user_id uuid not null references users(id) on delete cascade,
    node_id uuid not null references curriculum_nodes(id) on delete cascade,
    mastery real not null default 0 check (mastery between 0 and 1),
    attempts int not null default 0, correct int not null default 0,
    confidence smallint check (confidence between 1 and 5),    -- self-reported
    status text not null default 'not_started' check (status in ('not_started','learning','practicing','revision','confident','completed')),
    corrected boolean not null default false,                  -- the learner overrode the estimate
    last_practiced timestamptz, updated_at timestamptz not null default now(),
    primary key (user_id, node_id)
);
create table questions (
    id uuid primary key default gen_random_uuid(),
    node_id uuid not null references curriculum_nodes(id) on delete cascade,
    owner_id uuid references users(id) on delete cascade,
    prompt text not null, choices jsonb not null, answer text not null, explanation text,
    difficulty smallint not null default 2 check (difficulty between 1 and 3),
    verified boolean not null default false, source text not null default 'user' check (source in ('starter','user','ai'))
);
create index questions_node_idx on questions(node_id);
create table diagnostics (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    curriculum_id uuid not null references curricula(id) on delete cascade,
    status text not null default 'open' check (status in ('open','done')),
    created_at timestamptz not null default now(), finished_at timestamptz
);
create table attempts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    node_id uuid not null references curriculum_nodes(id) on delete cascade,
    question_id uuid references questions(id) on delete set null,
    diagnostic_id uuid references diagnostics(id) on delete cascade,
    correct boolean not null, hints int not null default 0,
    source text not null check (source in ('diagnostic','practice','self')),
    created_at timestamptz not null default now()
);
create index attempts_user_idx on attempts(user_id, created_at desc);

insert into curricula(id, owner_id, title, board, grade, subject, source, verified) values ('aaaaaaaa-0000-4000-8000-000000000001', null, 'Starter: Fractions', 'Any', '5-6', 'Maths', 'starter', false);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', NULL, 'unit', 'Fractions', 'Parts of a whole, comparing and adding fractions', 0, NULL);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'topic', 'Understanding fractions', 'Numerator, denominator and fractions as parts of a whole', 1, 30);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'topic', 'Equivalent fractions', 'Different fractions that name the same amount', 2, 30);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'topic', 'Comparing fractions', 'Deciding which fraction is larger', 3, 30);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'topic', 'Adding fractions with like denominators', 'Add fractions that share a denominator', 4, 30);
insert into curriculum_nodes(id, curriculum_id, parent_id, kind, title, description, position, est_minutes) values ('a4000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'topic', 'Adding fractions with unlike denominators', 'Use equivalent fractions to add', 5, 30);
insert into curriculum_edges values ('a4000000-0000-0000-0000-000000000002','a4000000-0000-0000-0000-000000000003');
insert into curriculum_edges values ('a4000000-0000-0000-0000-000000000003','a4000000-0000-0000-0000-000000000004');
insert into curriculum_edges values ('a4000000-0000-0000-0000-000000000002','a4000000-0000-0000-0000-000000000005');
insert into curriculum_edges values ('a4000000-0000-0000-0000-000000000003','a4000000-0000-0000-0000-000000000006');
insert into curriculum_edges values ('a4000000-0000-0000-0000-000000000005','a4000000-0000-0000-0000-000000000006');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000002', null, 'A pizza is cut into 8 equal slices and you eat 3. What fraction did you eat?', '["3/8", "8/3", "5/8", "3/5"]'::jsonb, '3/8', 'You ate 3 of the 8 equal slices, so the numerator is 3 and the denominator is 8.', 1, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000002', null, 'In the fraction 5/9, what does the 9 (the denominator) tell us?', '["The number of equal parts in the whole", "The number of parts we have", "The size of each part in cm", "How many wholes there are"]'::jsonb, 'The number of equal parts in the whole', 'The denominator says how many equal parts the whole is split into.', 2, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000002', null, 'Which of these fractions is greater than 1?', '["7/4", "4/7", "3/3", "2/9"]'::jsonb, '7/4', 'A fraction is greater than 1 when the numerator is bigger than the denominator. 3/3 is exactly 1.', 3, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000003', null, 'Which fraction is equal to 1/2?', '["2/4", "2/3", "1/3", "3/4"]'::jsonb, '2/4', 'Multiply the top and bottom of 1/2 by 2 to get 2/4.', 1, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000003', null, '3/4 = ?/12. What number goes in the blank?', '["9", "6", "8", "12"]'::jsonb, '9', '4 x 3 = 12, so multiply the top by 3 too: 3 x 3 = 9.', 2, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000003', null, 'Which pair is NOT equivalent?', '["4/6 and 6/8", "2/3 and 8/12", "3/5 and 6/10", "1/4 and 5/20"]'::jsonb, '4/6 and 6/8', '4/6 simplifies to 2/3 but 6/8 simplifies to 3/4, so they are different.', 3, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000004', null, 'Which is larger: 3/8 or 5/8?', '["5/8", "3/8", "They are equal", "Cannot tell"]'::jsonb, '5/8', 'Same denominator, so compare the numerators: 5 is more than 3.', 1, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000004', null, 'Which is larger: 1/3 or 1/5?', '["1/3", "1/5", "They are equal", "Cannot tell"]'::jsonb, '1/3', 'Thirds are bigger pieces than fifths, because the whole is cut into fewer parts.', 2, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000004', null, 'Which list is in order from smallest to largest: 1/2, 1/3, 3/4?', '["1/3, 1/2, 3/4", "1/2, 1/3, 3/4", "3/4, 1/2, 1/3", "1/3, 3/4, 1/2"]'::jsonb, '1/3, 1/2, 3/4', 'As decimals these are about 0.33, 0.5 and 0.75.', 3, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000005', null, '2/7 + 3/7 = ?', '["5/7", "5/14", "6/14", "1/7"]'::jsonb, '5/7', 'Same denominator: add the numerators and keep the denominator.', 1, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000005', null, '3/10 + 4/10 + 1/10 = ?', '["8/10", "8/30", "7/10", "12/10"]'::jsonb, '8/10', '3 + 4 + 1 = 8 tenths.', 2, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000005', null, '5/6 + 4/6 = ?', '["9/6, which is 1 and 1/2", "9/12", "1/6", "20/6"]'::jsonb, '9/6, which is 1 and 1/2', '5 + 4 = 9 sixths. 9/6 is more than one whole: 1 and 3/6, which is 1 and 1/2.', 3, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000006', null, '1/2 + 1/4 = ?', '["3/4", "2/6", "1/6", "2/4"]'::jsonb, '3/4', 'Change 1/2 to 2/4, then 2/4 + 1/4 = 3/4.', 1, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000006', null, '1/3 + 1/6 = ?', '["1/2", "2/9", "1/9", "2/6"]'::jsonb, '1/2', '1/3 = 2/6, so 2/6 + 1/6 = 3/6 = 1/2.', 2, false, 'starter');
insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values ('a4000000-0000-0000-0000-000000000006', null, '2/3 + 3/4 = ?', '["17/12", "5/7", "5/12", "6/12"]'::jsonb, '17/12', '2/3 = 8/12 and 3/4 = 9/12, so the sum is 17/12.', 3, false, 'starter');
