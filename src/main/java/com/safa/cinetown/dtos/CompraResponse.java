package com.safa.cinetown.dtos;

import java.math.BigDecimal;
import java.util.List;

public record CompraResponse(
        String codCompra,
        Integer numEntradas,
        BigDecimal precioTotal,
        List<Integer> butacas
) {
}
