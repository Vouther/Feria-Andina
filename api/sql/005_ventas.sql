CREATE INDEX IF NOT EXISTS pedidos_entregados_cooperativa_fecha_idx
  ON pedidos (cooperativa_id, entregado_en)
  WHERE estado = 'entregado';
