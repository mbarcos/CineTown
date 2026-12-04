package com.safa.cinetown.servicios;

import com.safa.cinetown.dtos.EntradasCompradas;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

record OcupacionButacas(long entradasVendidas, Set<Integer> butacasAsignadas, long entradasSinButaca) {

    static OcupacionButacas calcular(List<EntradasCompradas> compras) {
        long entradasVendidas = 0;
        long entradasSinButaca = 0;
        Set<Integer> asignadas = new HashSet<>();

        for (EntradasCompradas compra : compras) {
            entradasVendidas += compra.numEntradas();
            if (compra.butacas() == null) {
                entradasSinButaca += compra.numEntradas();
            } else {
                asignadas.addAll(compra.butacas());
            }
        }

        return new OcupacionButacas(entradasVendidas, asignadas, entradasSinButaca);
    }

    Set<Integer> butacasOcupadas(int capacidad) {
        Set<Integer> ocupadas = new HashSet<>(butacasAsignadas);
        long pendientes = entradasSinButaca;
        // Las compras anteriores a la numeración consumen las últimas plazas libres.
        for (int numero = capacidad; numero > 0 && pendientes > 0; numero--) {
            if (ocupadas.add(numero)) {
                pendientes--;
            }
        }
        return ocupadas;
    }
}
