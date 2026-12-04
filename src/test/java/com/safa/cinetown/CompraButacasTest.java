package com.safa.cinetown;

import com.safa.cinetown.dtos.CompraResponse;
import com.safa.cinetown.dtos.request.CompraRequest;
import com.safa.cinetown.dtos.request.SesionRequest;
import com.safa.cinetown.excepciones.ConflictoException;
import com.safa.cinetown.excepciones.ReglaNegocioException;
import com.safa.cinetown.modelos.ClasificacionEdad;
import com.safa.cinetown.modelos.Compra;
import com.safa.cinetown.modelos.Pelicula;
import com.safa.cinetown.modelos.Sala;
import com.safa.cinetown.modelos.Sesion;
import com.safa.cinetown.servicios.CompraService;
import com.safa.cinetown.servicios.SesionService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "app.correo.remitente=pruebas@example.com")
class CompraButacasTest {
    private static final String EMAIL = "cliente@example.com";
    private static final BigDecimal PRECIO = new BigDecimal("8.00");

    private final EntityManager entidades;
    private final TransactionTemplate transaccion;
    private final CompraService compras;
    private final SesionService sesiones;

    @MockitoBean
    private JavaMailSender correo;

    private Pelicula pelicula;
    private Sala sala;
    private Sala salaPequena;
    private Sesion sesion;
    private Sesion otraSesion;

    @Autowired
    CompraButacasTest(EntityManager entidades, TransactionTemplate transaccion,
                      CompraService compras, SesionService sesiones) {
        this.entidades = entidades;
        this.transaccion = transaccion;
        this.compras = compras;
        this.sesiones = sesiones;
    }

    @BeforeEach
    void crearSesiones() {
        transaccion.executeWithoutResult(estado -> {
            int ultimoNumero = entidades.createQuery("SELECT COALESCE(MAX(s.numero), 0) FROM Sala s", Integer.class)
                    .getSingleResult();
            sala = new Sala(null, ultimoNumero + 1, 10);
            salaPequena = new Sala(null, ultimoNumero + 2, 4);
            pelicula = new Pelicula();
            pelicula.setTitulo("Película para probar la compra de butacas");
            pelicula.setDuracion(90);
            pelicula.setAnio(2025);
            pelicula.setClasificacion(ClasificacionEdad.TP);
            entidades.persist(sala);
            entidades.persist(salaPequena);
            entidades.persist(pelicula);
            LocalDateTime inicio = LocalDateTime.now().plusDays(2);
            sesion = new Sesion(null, pelicula, inicio, inicio.plusMinutes(90), PRECIO, sala);
            otraSesion = new Sesion(null, pelicula, inicio.plusDays(1), inicio.plusDays(1).plusMinutes(90), PRECIO, sala);
            entidades.persist(sesion);
            entidades.persist(otraSesion);
        });
    }

    @AfterEach
    void borrarDatosDePrueba() {
        transaccion.executeWithoutResult(estado -> {
            entidades.createQuery("DELETE FROM Compra c WHERE c.sesion.id IN :sesiones")
                    .setParameter("sesiones", List.of(sesion.getId(), otraSesion.getId())).executeUpdate();
            entidades.remove(entidades.getReference(Sesion.class, sesion.getId()));
            entidades.remove(entidades.getReference(Sesion.class, otraSesion.getId()));
            entidades.remove(entidades.getReference(Pelicula.class, pelicula.getId()));
            entidades.remove(entidades.getReference(Sala.class, sala.getId()));
            entidades.remove(entidades.getReference(Sala.class, salaPequena.getId()));
        });
    }

    @Test
    void vendeCadaButacaUnaVezPorSesionYLaLiberaAlCancelar() throws Exception {
        CyclicBarrier inicio = new CyclicBarrier(2);
        try (var ejecutor = Executors.newFixedThreadPool(2)) {
            var primera = ejecutor.submit(() -> comprarAlMismoTiempo(inicio));
            var segunda = ejecutor.submit(() -> comprarAlMismoTiempo(inicio));
            List<CompraResponse> confirmadas = List.of(primera.get(10, TimeUnit.SECONDS),
                            segunda.get(10, TimeUnit.SECONDS)).stream()
                    .flatMap(Optional::stream).toList();
            assertThat(confirmadas).hasSize(1);
            assertThat(sesiones.consultarSesionPorId(sesion.getId()).butacasOcupadas()).containsExactly(3);

            assertThat(comprar(otraSesion, 3).butacas()).containsExactly(3);
            String codigo = confirmadas.getFirst().codCompra();
            compras.cancelarCompra(codigo, null, true);
            assertThat(sesiones.consultarSesionPorId(sesion.getId()).butacasOcupadas()).isEmpty();
            assertThat(compras.consultarCompra(codigo, null, true).butacas()).containsExactly(3);
            assertThat(comprar(sesion, 3).butacas()).containsExactly(3);
        }
    }

    @Test
    void conservaElAforoDeLasComprasAntiguasYProtegeLasButacasVendidasAlCambiarDeSala() {
        Compra antigua = new Compra();
        antigua.setSesion(sesion);
        antigua.setNumEntradas(2);
        antigua.setCodCompra(UUID.randomUUID().toString().substring(0, 8));
        antigua.setEmail(EMAIL);
        antigua.setPrecioTotal(PRECIO.multiply(BigDecimal.valueOf(2)));
        transaccion.executeWithoutResult(estado -> entidades.persist(antigua));

        var disponibilidad = sesiones.consultarSesionPorId(sesion.getId());
        assertThat(disponibilidad.asientosLibres()).isEqualTo(8);
        assertThat(disponibilidad.butacasOcupadas()).containsExactly(9, 10);
        assertThat(compras.consultarCompra(antigua.getCodCompra(), null, true).butacas()).isEmpty();
        assertThatThrownBy(() -> comprar(sesion, 9)).isInstanceOf(ConflictoException.class);
        comprar(sesion, 8);

        SesionRequest cambio = new SesionRequest(pelicula.getId(), salaPequena.getId(), sesion.getFechaHoraInicio(), PRECIO);
        assertThatThrownBy(() -> sesiones.modificarSesion(sesion.getId(), cambio))
                .isInstanceOf(ReglaNegocioException.class)
                .hasMessageContaining("butacas");

        compras.cancelarCompra(antigua.getCodCompra(), null, true);
        assertThat(sesiones.consultarSesionPorId(sesion.getId()).butacasOcupadas()).containsExactly(8);
    }

    private Optional<CompraResponse> comprarAlMismoTiempo(CyclicBarrier inicio) throws Exception {
        inicio.await(5, TimeUnit.SECONDS);
        try {
            return Optional.of(comprar(sesion, 3));
        } catch (ConflictoException ocupada) {
            return Optional.empty();
        }
    }

    private CompraResponse comprar(Sesion sesion, int butaca) {
        return compras.comprarEntradas(new CompraRequest(sesion.getId(), 1, EMAIL, List.of(butaca)), null, false);
    }
}
