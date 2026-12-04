ALTER TABLE compra
    ADD COLUMN butacas integer[],
    ADD CONSTRAINT ck_compra_butacas CHECK (
        butacas IS NULL OR (
            cardinality(butacas) = num_entradas
            AND array_ndims(butacas) = 1
            AND array_position(butacas, NULL) IS NULL
            AND 0 < ALL (butacas)
        )
    );

CREATE INDEX ix_compra_sesion_activa ON compra (sesion_id) WHERE estado;
