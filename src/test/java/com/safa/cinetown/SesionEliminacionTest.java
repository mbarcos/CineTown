package com.safa.cinetown;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.mail.host=localhost",
        "spring.mail.username=test",
        "spring.mail.password=test",
        "app.correo.remitente=test@example.com"
})
@Transactional
class SesionEliminacionTest {
    private final MockMvc mvc;
    private final JdbcTemplate jdbc;
    private final EntityManager entityManager;
    private Integer sesionId;

    @Autowired
    SesionEliminacionTest(WebApplicationContext contexto, JdbcTemplate jdbc, EntityManager entityManager) {
        this.mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
        this.jdbc = jdbc;
        this.entityManager = entityManager;
    }

    @BeforeEach
    void crearSesion() {
        Integer peliculaId = jdbc.queryForObject("""
                INSERT INTO cine.pelicula (titulo, duracion, anio, clasificacion)
                VALUES ('Película de prueba', 120, 2026, 'TP') RETURNING id
                """, Integer.class);
        Integer salaId = jdbc.queryForObject("""
                INSERT INTO cine.sala (numero, capacidad)
                SELECT COALESCE(MAX(numero), 0) + 1, 80 FROM cine.sala RETURNING id
                """, Integer.class);
        sesionId = jdbc.queryForObject("""
                INSERT INTO cine.sesion (pelicula_id, sala_id, fecha_hora_inicio, fecha_hora_fin, precio_base)
                VALUES (?, ?, CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '26 hours', 8)
                RETURNING id
                """, Integer.class, peliculaId, salaId);
    }

    @Test
    void eliminaLaFilaDePostgresYDevuelve404SiSeRepite() throws Exception {
        var solicitud = delete("/sesiones/{id}", sesionId)
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")));

        mvc.perform(solicitud).andExpect(status().isNoContent());
        entityManager.flush();
        assertThat(existeSesion()).isFalse();
        mvc.perform(solicitud).andExpect(status().isNotFound());
    }

    @Test
    void eliminaLaSesionYLasComprasSiTodasEstanCanceladas() throws Exception {
        crearCompra("DELTEST1", false);
        crearCompra("DELTEST2", false);

        mvc.perform(delete("/sesiones/{id}", sesionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isNoContent());
        entityManager.flush();
        assertThat(existeSesion()).isFalse();
        assertThat(estadosDeCompras()).isEmpty();
    }

    @Test
    void conservaLaSesionYTodasSusComprasSiAlgunaSigueActiva() throws Exception {
        crearCompra("DELTEST1", false);
        crearCompra("DELTEST2", true);

        mvc.perform(delete("/sesiones/{id}", sesionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("No se puede eliminar la sesión porque tiene compras activas."));
        assertThat(existeSesion()).isTrue();
        assertThat(estadosDeCompras()).containsExactlyInAnyOrder(false, true);
    }

    @Test
    void exigeElRolDeAdministrador() throws Exception {
        mvc.perform(delete("/sesiones/{id}", sesionId)).andExpect(status().isUnauthorized());
        mvc.perform(delete("/sesiones/{id}", sesionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CLIENTE"))))
                .andExpect(status().isForbidden());
        assertThat(existeSesion()).isTrue();
    }

    @Test
    void rechazaUnIdentificadorNoNumerico() throws Exception {
        mvc.perform(delete("/sesiones/{id}", "incorrecto")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isBadRequest());
    }

    private boolean existeSesion() {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM cine.sesion WHERE id = ?)", Boolean.class, sesionId));
    }

    private void crearCompra(String codigo, boolean estado) {
        jdbc.update("""
                INSERT INTO cine.compra (sesion_id, email, num_entradas, cod_compra, precio_total, estado)
                VALUES (?, 'prueba@example.com', 1, ?, 8, ?)
                """, sesionId, codigo, estado);
    }

    private List<Boolean> estadosDeCompras() {
        return jdbc.queryForList("SELECT estado FROM cine.compra WHERE sesion_id = ?", Boolean.class, sesionId);
    }
}
