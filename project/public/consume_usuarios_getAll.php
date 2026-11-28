<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../clients/UsuariosClient.php';

// 1. Configuración de conexión y credenciales
$baseUrl = 'http://localhost/myflow/project/public/api/UsuariosApi.php';
$token = 'token_83f0cd79fafcbe90ed8fc7b70ccfb3fa';
$primaryKey = 'id_usuario';

$api = new UsuariosClient($baseUrl, $token, $primaryKey);

$response = $api->getAll();
echo json_encode(['success' => true, 'data' => $response]);

exit;
