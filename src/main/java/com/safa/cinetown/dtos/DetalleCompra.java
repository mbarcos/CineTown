package com.safa.cinetown.dtos;

import java.time.LocalDateTime;
import java.util.List;

public record DetalleCompra(
        String codCompra,
        Integer numeroSala,
        LocalDateTime fechaHoraInicio,
        String titulo,
        List<Integer> butacas
) {
    public DetalleCompra {
        butacas = butacas == null ? List.of() : List.copyOf(butacas);
    }
}
