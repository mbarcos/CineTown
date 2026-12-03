package com.safa.cinetown;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.mail.host=localhost", "spring.mail.username=test", "spring.mail.password=test",
        "app.correo.remitente=test@example.com"
})
@Transactional
@Sql(statements = {
        "INSERT INTO cine.usuario (nombre_usuario, password, rol) VALUES ('cliente_filtros', 'prueba', 'cliente')",
        """
        INSERT INTO cine.compra (sesion_id, usuario_id, email, num_entradas, cod_compra, fecha_compra, precio_total, estado)
        SELECT (SELECT min(id) FROM cine.sesion),
               CASE WHEN propia THEN (SELECT id FROM cine.usuario WHERE nombre_usuario = 'cliente_filtros') END,
               'prueba@example.com', 1, codigo, fecha, 8, activa
        FROM (VALUES ('FILTRO01', true,  timestamp '2035-02-10 00:00:00', true),
                     ('FILTRO02', false, timestamp '2035-02-10 23:59:59', true),
                     ('FILTRO03', true,  timestamp '2035-02-11 00:00:00', true),
                     ('FILTRO04', true,  timestamp '2035-02-10 12:00:00', false),
                     ('DISTINTO', true,  timestamp '2035-02-10 12:00:00', true))
             AS datos(codigo, propia, fecha, activa);
        """
})
class ComprasFiltrosTest {
    private final MockMvc mvc;

    @Autowired
    ComprasFiltrosTest(WebApplicationContext contexto) {
        mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
    }

    @Test
    @WithMockUser(roles = "TAQUILLA")
    void filtraAntesDePaginarEIncluyeLasComprasDeInvitados() throws Exception {
        mvc.perform(get("/compras").param("codigo", "  ilTr  ").param("fecha", "2035-02-10")
                        .param("estado", "true").param("size", "1").param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content[0].codCompra").value("FILTRO02"));
    }

    @Test
    @WithMockUser(username = "cliente_filtros", roles = "CLIENTE")
    void limitaLaBusquedaAlHistorialDelClienteYAdmiteComprasCanceladas() throws Exception {
        mvc.perform(get("/compras").param("codigo", "iltro").param("fecha", "2035-02-10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/compras").param("codigo", "iltro").param("estado", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].codCompra").value("FILTRO04"));
    }
}
