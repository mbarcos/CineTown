package com.safa.cinetown.dtos;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CompraResumen(
        String codCompra,
        String titulo,
        Integer numeroSala,
        LocalDateTime fechaHoraInicio,
        Integer numEntradas,
        BigDecimal precioTotal,
        Boolean estado,
        LocalDateTime fechaCompra,
        List<Integer> butacas
) {
    public CompraResumen {
        butacas = butacas == null ? List.of() : List.copyOf(butacas);
    }
}
