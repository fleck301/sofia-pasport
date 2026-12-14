-- Read-only projection for participants with events in sofia30.db.
-- Compare with ecosystem.overview. No note or chat text leaves SQLite.
WITH boundaries AS (
    SELECT person,
           max(CASE WHEN kind IN ('reset', 'restore') THEN id ELSE 0 END) AS start_id
    FROM log
    GROUP BY person
),
events AS (
    SELECT l.person, l.id, l.kind,
           json_extract(l.body, '$.ref') AS ref,
           json_extract(l.body, '$.practice_step') AS step_index,
           coalesce(json_extract(l.body, '$.observation'), 0) AS is_note
    FROM log AS l
    JOIN boundaries AS b ON b.person = l.person AND l.id > b.start_id
),
inbox AS (
    SELECT person,
           max(CASE WHEN kind = 'letter' AND NOT is_note THEN id ELSE 0 END) AS last_answer,
           count(*) FILTER (WHERE kind = 'letter' AND is_note) AS observations
    FROM events
    GROUP BY person
)
SELECT b.person,
       count(*) FILTER (
           WHERE e.kind IN ('fact', 'edit')
             AND e.step_index IS NOT NULL
             AND NOT EXISTS (
                 SELECT 1 FROM events AS change
                 WHERE change.person = e.person AND change.ref = e.id
                   AND change.kind IN ('forget', 'edit') AND change.id > e.id
             )
       ) AS outcomes,
       coalesce(i.observations, 0) AS observations,
       count(*) FILTER (
           WHERE e.kind = 'mentor_reply' AND e.id > i.last_answer
       ) AS pending
FROM boundaries AS b
LEFT JOIN events AS e ON e.person = b.person
LEFT JOIN inbox AS i ON i.person = b.person
GROUP BY b.person, i.observations, i.last_answer
ORDER BY b.person;
