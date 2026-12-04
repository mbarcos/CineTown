package com.safa.cinetown.dtos;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.safa.cinetown.modelos.TarifaEntrada;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record SesionConAsientos(
        Integer id,
        String titulo,
        Integer numeroSala,
        LocalDateTime fechaHoraInicio,
        LocalDateTime fechaHoraFin,
        BigDecimal precioBase,
        Integer capacidad,
        Integer asientosLibres,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<Integer> butacasOcupadas
) {
    public SesionConAsientos(
            Integer id, String titulo, Integer numeroSala, LocalDateTime fechaHoraInicio,
            LocalDateTime fechaHoraFin, BigDecimal precioBase, Integer capacidad, Integer asientosLibres) {
        this(id, titulo, numeroSala, fechaHoraInicio, fechaHoraFin, precioBase, capacidad, asientosLibres, null);
    }

    public BigDecimal getPrecioEntrada() {
        return TarifaEntrada.calcular(precioBase, fechaHoraInicio);
    }
}
