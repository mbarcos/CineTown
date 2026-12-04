package com.safa.cinetown.dtos.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CompraRequest(
        @NotNull(message = "La sesión es obligatoria")
        Integer sesionId,

        @NotNull(message = "El número de entradas es obligatorio")
        @Min(value = 1, message = "La compra debe incluir al menos una entrada")
        @Max(value = 10, message = "La compra no puede superar las 10 entradas")
        Integer numEntradas,

        @NotBlank(message = "El email es obligatorio")
        @Email(message = "El email no tiene un formato válido")
        String email,

        @NotNull(message = "Las butacas son obligatorias")
        @Size(min = 1, max = 10, message = "Selecciona entre 1 y 10 butacas")
        List<@NotNull(message = "El número de butaca es obligatorio")
             @Positive(message = "El número de butaca debe ser positivo") Integer> butacas
) {
}
