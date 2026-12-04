package com.safa.cinetown.servicios;

import com.safa.cinetown.conversores.CompraMapper;
import com.safa.cinetown.dtos.CompraResumen;
import com.safa.cinetown.dtos.CompraResponse;
import com.safa.cinetown.dtos.DetalleCompra;
import com.safa.cinetown.dtos.request.CompraRequest;
import com.safa.cinetown.excepciones.AsientosInsuficientesException;
import com.safa.cinetown.excepciones.ConflictoException;
import com.safa.cinetown.excepciones.RecursoNoEncontradoException;
import com.safa.cinetown.excepciones.ReglaNegocioException;
import com.safa.cinetown.modelos.Compra;
import com.safa.cinetown.modelos.Sesion;
import com.safa.cinetown.modelos.TarifaEntrada;
import com.safa.cinetown.modelos.Usuario;
import com.safa.cinetown.repositorios.ICompraRepository;
import com.safa.cinetown.repositorios.ISesionRepository;
import com.safa.cinetown.repositorios.IUsuarioRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@AllArgsConstructor
@Validated
public class CompraService {
    private static final String SESION_NO_ENCONTRADA = "No se encontró la sesión";
    private static final String COMPRA_NO_ENCONTRADA = "No se encontró la compra";
    private static final String USUARIO_NO_ENCONTRADO =
            "No se encontró el usuario autenticado";
    private static final int LONGITUD_CODIGO_COMPRA = 8;
    private static final int HORAS_LIMITE_CANCELACION = 1;
    private static final String CARACTERES_CODIGO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ICompraRepository compraRepository;
    private final IUsuarioRepository usuarioRepository;
    private final ISesionRepository sesionRepository;
    private final CompraMapper mapper;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CompraResponse comprarEntradas(
            @NotNull(message = "La compra es obligatoria") @Valid CompraRequest request,
            String nombreUsuario,
            boolean asociarUsuario) {
        Sesion sesion = obtenerSesion(request.sesionId());
        validarSesionAptaParaCompra(sesion);
        validarButacasDisponibles(sesion, request);

        Compra compra = crearCompra(request, sesion, nombreUsuario, asociarUsuario);
        Compra guardada = compraRepository.save(compra);
        eventPublisher.publishEvent(new CompraConfirmadaEvent(
                guardada.getCodCompra(), guardada.getEmail(),
                sesion.getPelicula().getTitulo(), sesion.getFechaHoraInicio(),
                sesion.getSala().getNumero(), guardada.getNumEntradas(),
                guardada.getPrecioTotal(), guardada.getButacas()));
        return mapper.aRespuesta(guardada);
    }

    private Sesion obtenerSesion(Integer sesionId) {
        return sesionRepository.encuentraPorIdParaActualizar(sesionId)
                .orElseThrow(() -> new RecursoNoEncontradoException(SESION_NO_ENCONTRADA));
    }

    private void validarSesionAptaParaCompra(Sesion sesion) {
        if (!sesion.getFechaHoraInicio().isAfter(LocalDateTime.now())) {
            throw new ReglaNegocioException(
                    "No se pueden comprar entradas para una sesión que ya ha comenzado");
        }
    }

    private void validarButacasDisponibles(Sesion sesion, CompraRequest request) {
        List<Integer> butacas = request.butacas();
        int capacidad = sesion.getSala().getCapacidad();
        if (butacas.size() != request.numEntradas()) {
            throw new ReglaNegocioException("Selecciona una butaca por cada entrada");
        }
        if (new HashSet<>(butacas).size() != butacas.size()) {
            throw new ReglaNegocioException("No se puede seleccionar la misma butaca dos veces");
        }
        if (butacas.stream().anyMatch(numero -> numero > capacidad)) {
            throw new ReglaNegocioException("La selección contiene una butaca que no existe en la sala");
        }

        OcupacionButacas ocupacion = OcupacionButacas.calcular(
                compraRepository.encuentraEntradasActivasPorSesion(sesion.getId()));
        if (butacas.size() > capacidad - ocupacion.entradasVendidas()) {
            throw new AsientosInsuficientesException(
                    "No hay suficientes asientos disponibles para la sesión");
        }
        Set<Integer> ocupadas = ocupacion.butacasOcupadas(capacidad);
        if (butacas.stream().anyMatch(ocupadas::contains)) {
            throw new ConflictoException("Alguna de las butacas seleccionadas ya está ocupada");
        }
    }

    private Compra crearCompra(
            CompraRequest request,
            Sesion sesion,
            String nombreUsuario,
            boolean asociarUsuario) {
        Compra compra = mapper.aEntidad(request);
        compra.setSesion(sesion);
        compra.setButacas(request.butacas().stream().sorted().toList());
        compra.setPrecioTotal(calcularPrecioTotal(sesion, request.numEntradas()));
        compra.setCodCompra(generarCodigoUnico());
        if (asociarUsuario) {
            compra.setUsuario(buscarUsuarioAutenticado(nombreUsuario));
        }
        return compra;
    }

    private BigDecimal calcularPrecioTotal(Sesion sesion, int numEntradas) {
        BigDecimal precioUnitario =
                TarifaEntrada.calcular(sesion.getPrecioBase(), sesion.getFechaHoraInicio());
        return precioUnitario.multiply(BigDecimal.valueOf(numEntradas));
    }

    private Usuario buscarUsuarioAutenticado(String nombreUsuario) {
        return usuarioRepository.findByNombreUsuario(nombreUsuario)
                .orElseThrow(() -> new RecursoNoEncontradoException(USUARIO_NO_ENCONTRADO));
    }

    private String generarCodigoUnico() {
        String codigo;
        do {
            StringBuilder resultado = new StringBuilder(LONGITUD_CODIGO_COMPRA);
            for (int i = 0; i < LONGITUD_CODIGO_COMPRA; i++) {
                resultado.append(CARACTERES_CODIGO.charAt(
                        RANDOM.nextInt(CARACTERES_CODIGO.length())));
            }
            codigo = resultado.toString();
        } while (compraRepository.existsByCodCompra(codigo));
        return codigo;
    }

    @Transactional(readOnly = true)
    public Page<CompraResumen> consultarCompras(
            String nombreUsuario,
            boolean consultarTodas,
            Pageable pageable) {
        if (consultarTodas) {
            return compraRepository.encuentraTodasLasCompras(pageable);
        }

        Integer usuarioId = buscarUsuarioAutenticado(nombreUsuario).getId();

        return compraRepository.encuentraComprasDeUsuario(usuarioId, pageable);
    }

    @Transactional(readOnly = true)
    public DetalleCompra consultarCompra(
            String codigo,
            String nombreUsuario,
            boolean consultarTodas) {
        if (!consultarTodas) {
            Integer usuarioId = buscarUsuarioAutenticado(nombreUsuario).getId();

            if (!compraRepository.existsByCodCompraAndUsuario_Id(codigo, usuarioId)) {
                throw new RecursoNoEncontradoException(COMPRA_NO_ENCONTRADA);
            }
        }

        return compraRepository.encuentraDetalleCompraPorCodigo(codigo)
                .orElseThrow(() -> new RecursoNoEncontradoException(COMPRA_NO_ENCONTRADA));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void cancelarCompra(
            String codigo,
            String nombreUsuario,
            boolean puedeCancelarCompraAjena) {
        Integer sesionId = compraRepository.encuentraSesionIdPorCodigo(codigo)
                .orElseThrow(() -> new RecursoNoEncontradoException(COMPRA_NO_ENCONTRADA));
        obtenerSesion(sesionId);
        Compra compra = compraRepository.encuentraPorCodigoParaActualizar(codigo)
                .orElseThrow(() -> new RecursoNoEncontradoException(COMPRA_NO_ENCONTRADA));

        if (!puedeCancelarCompraAjena) {
            Integer usuarioId = buscarUsuarioAutenticado(nombreUsuario).getId();
            if (compra.getUsuario() == null
                    || !Objects.equals(compra.getUsuario().getId(), usuarioId)) {
                throw new RecursoNoEncontradoException(COMPRA_NO_ENCONTRADA);
            }
        }

        validarCancelacionPermitida(compra);
        compra.setEstado(false);
        compraRepository.save(compra);
    }

    private void validarCancelacionPermitida(Compra compra) {
        if (Boolean.FALSE.equals(compra.getEstado())) {
            throw new ReglaNegocioException("La compra ya está cancelada");
        }
        if (Boolean.TRUE.equals(compra.getParkingUsado())) {
            throw new ReglaNegocioException(
                    "No se puede cancelar una compra cuyo parking ya se ha canjeado");
        }

        LocalDateTime limiteCancelacion = compra.getSesion().getFechaHoraInicio()
                .minusHours(HORAS_LIMITE_CANCELACION);
        if (LocalDateTime.now().isAfter(limiteCancelacion)) {
            throw new ReglaNegocioException(
                    "La compra solo se puede cancelar hasta una hora antes de la sesión");
        }
    }
}
