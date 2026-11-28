<?php
namespace Domain\Entities;

class ProveedoresEntity {
    private $field_id_proveedor;
    private $field_nombre_proveedor;
    private $field_usuario_id;

    public function __construct(array $data) {
        $this->field_id_proveedor = $data['id_proveedor'] ?? null;
        $this->field_nombre_proveedor = $data['nombre_proveedor'] ?? null;
        $this->field_usuario_id = $data['usuario_id'] ?? null;
    }

    public function toArray(): array {
        return [
            'id_proveedor' => $this->field_id_proveedor,
            'nombre_proveedor' => $this->field_nombre_proveedor,
            'usuario_id' => $this->field_usuario_id,
        ];
    }
}
