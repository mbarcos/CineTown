-- Añade pases de mañana y mediodía a una base PostgreSQL existente.
-- Por defecto cubre hoy y los 29 días siguientes, en horario de Madrid.
-- Ajusta el rango en "dias" y los precios en "franjas".

BEGIN;

-- Mantiene estable la programación entre la comprobación y el INSERT.
LOCK TABLE cine.sesion IN SHARE ROW EXCLUSIVE MODE;

WITH configuracion AS (
    SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Madrid') AS ahora
),
dias AS (
    SELECT c.ahora::date + d.desplazamiento AS dia, d.desplazamiento, c.ahora
    FROM configuracion c
    CROSS JOIN generate_series(0, 29) AS d(desplazamiento)
),
franjas (posicion, hora, precio) AS (
    VALUES (0, TIME '11:00', 6.50),
           (1, TIME '13:30', 7.50)
),
peliculas AS (
    -- 150 minutos entre pases, incluidos los 20 minutos de limpieza.
    SELECT id, duracion, row_number() OVER (ORDER BY id) - 1 AS posicion,
           count(*) OVER () AS total
    FROM cine.pelicula
    WHERE activo AND duracion <= 130
),
salas AS (
    SELECT id, row_number() OVER (ORDER BY numero) - 1 AS posicion
    FROM cine.sala
),
candidatas AS (
    SELECT p.id AS pelicula_id, sa.id AS sala_id, d.dia + f.hora AS inicio,
           d.dia + f.hora + p.duracion * INTERVAL '1 minute' AS fin,
           f.precio + CASE WHEN EXTRACT(ISODOW FROM d.dia) >= 5 THEN 1.50 ELSE 0 END AS precio
    FROM dias d
    CROSS JOIN franjas f
    CROSS JOIN salas sa
    JOIN peliculas p ON p.posicion = (d.desplazamiento * 2 + sa.posicion * 5 + f.posicion) % p.total
    WHERE d.dia + f.hora > d.ahora
)
INSERT INTO cine.sesion (pelicula_id, sala_id, fecha_hora_inicio, fecha_hora_fin, precio_base)
SELECT c.pelicula_id, c.sala_id, c.inicio, c.fin, c.precio
FROM candidatas c
WHERE NOT EXISTS (
    SELECT 1
    FROM cine.sesion s
    WHERE s.sala_id = c.sala_id
      AND s.fecha_hora_inicio < c.fin + INTERVAL '20 minutes'
      AND s.fecha_hora_fin + INTERVAL '20 minutes' > c.inicio
);

COMMIT;
