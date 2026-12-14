BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS productos_id_cooperativa_unico
  ON productos (id, cooperativa_id);

CREATE TABLE IF NOT EXISTS pedidos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id bigint NOT NULL REFERENCES usuarios (id),
  cooperativa_id bigint NOT NULL REFERENCES cooperativas (id),
  creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estado text NOT NULL DEFAULT 'pendiente_confirmacion'
    CHECK (estado IN ('pendiente_confirmacion', 'confirmado', 'preparado', 'entregado', 'rechazado')),
  entregado_en timestamptz,
  CHECK ((estado = 'entregado') = (entregado_en IS NOT NULL)),
  UNIQUE (id, cooperativa_id)
);

CREATE TABLE IF NOT EXISTS detalle_pedidos (
  pedido_id bigint NOT NULL,
  producto_id bigint NOT NULL,
  cooperativa_id bigint NOT NULL,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  precio_lista_unitario numeric(12, 2) NOT NULL
    CHECK (precio_lista_unitario >= 0 AND precio_lista_unitario <> 'NaN'::numeric),
  descuento_aplicado numeric NOT NULL DEFAULT 0 CHECK (descuento_aplicado BETWEEN 0 AND 1),
  precio_unitario_final numeric NOT NULL
    CHECK (precio_unitario_final = precio_lista_unitario * (1 - descuento_aplicado)),
  PRIMARY KEY (pedido_id, producto_id),
  FOREIGN KEY (pedido_id, cooperativa_id) REFERENCES pedidos (id, cooperativa_id),
  FOREIGN KEY (producto_id, cooperativa_id) REFERENCES productos (id, cooperativa_id)
);

COMMIT;
