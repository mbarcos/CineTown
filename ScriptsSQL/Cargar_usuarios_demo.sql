-- Cuentas de prueba con la contraseña 12345678, almacenada como hash BCrypt.
INSERT INTO cine.usuario (nombre_usuario, password, rol)
VALUES
    ('admin', '$2b$10$2y4mZs6qh8QdCQwDcQ9WR.C57ReCxF747l3wpSo/IGY9CfuchEtAm', 'admin'),
    ('taquilla', '$2b$10$8lhIBFKr1BeT6njYP3RXVuy2MZDN0.HmnFohO.m9Qj5tsJSTAT7tO', 'taquilla'),
    ('usuario', '$2b$10$tPFeJTqc/VmjJdjJCK7cl.G8YSmQIiDMmZ2CLeX3YamkA4.8KOCFa', 'cliente')
ON CONFLICT (nombre_usuario) DO NOTHING;
